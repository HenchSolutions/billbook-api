import type { AuditLogResponseDto } from "../../dtos/index.js";
import { auditRepository, type AuditLookupIds } from "./repository.js";

type IdSetBucket = {
  itemIds: Set<number>;
  partyIds: Set<number>;
  categoryIds: Set<number>;
  stockEntryIds: Set<number>;
  invoiceIds: Set<number>;
  paymentIds: Set<number>;
  creditNoteIds: Set<number>;
  unitIds: Set<number>;
  invoiceCommunicationIds: Set<number>;
  userIds: Set<number>;
};

type LookupMaps = {
  itemNames: Map<number, string>;
  partyNames: Map<number, string>;
  categoryNames: Map<number, string>;
  stockEntryLabels: Map<number, string>;
  invoiceNumbers: Map<number, string>;
  paymentLabels: Map<number, string>;
  creditNoteNumbers: Map<number, string>;
  unitLabels: Map<number, string>;
  invoiceCommunicationLabels: Map<number, string>;
  userNames: Map<number, string>;
};

export async function enrichAuditLogsWithReadableData(
  businessId: number,
  logs: AuditLogResponseDto[]
): Promise<AuditLogResponseDto[]> {
  if (logs.length === 0) return logs;

  const ids = collectIds(logs);
  const maps = await loadLookupMaps(businessId, ids);

  return logs.map((log) => ({
    ...log,
    actorName: log.actorUserId ? (maps.userNames.get(log.actorUserId) ?? null) : null,
    resourceName: resolveResourceName(log.resourceType, log.resourceId, maps),
    changes: enrichChanges(log.changes, maps),
  }));
}

function collectIds(logs: AuditLogResponseDto[]): IdSetBucket {
  const ids: IdSetBucket = {
    itemIds: new Set<number>(),
    partyIds: new Set<number>(),
    categoryIds: new Set<number>(),
    stockEntryIds: new Set<number>(),
    invoiceIds: new Set<number>(),
    paymentIds: new Set<number>(),
    creditNoteIds: new Set<number>(),
    unitIds: new Set<number>(),
    invoiceCommunicationIds: new Set<number>(),
    userIds: new Set<number>(),
  };

  for (const log of logs) {
    const resourceId = toEntityId(log.resourceId);

    switch (log.resourceType) {
      case "ITEM":
      case "LOW_STOCK_THRESHOLD":
        if (resourceId) ids.itemIds.add(resourceId);
        break;
      case "PARTY":
        if (resourceId) ids.partyIds.add(resourceId);
        break;
      case "CATEGORY":
        if (resourceId) ids.categoryIds.add(resourceId);
        break;
      case "STOCK_ENTRY":
        if (resourceId) ids.stockEntryIds.add(resourceId);
        break;
      case "INVOICE":
        if (resourceId) ids.invoiceIds.add(resourceId);
        break;
      case "PAYMENT":
        if (resourceId) ids.paymentIds.add(resourceId);
        break;
      case "CREDIT_NOTE":
        if (resourceId) ids.creditNoteIds.add(resourceId);
        break;
      case "UNIT":
        if (resourceId) ids.unitIds.add(resourceId);
        break;
      case "INVOICE_COMMUNICATION":
        if (resourceId) ids.invoiceCommunicationIds.add(resourceId);
        break;
      default:
        break;
    }

    if (log.actorUserId) ids.userIds.add(log.actorUserId);

    if (isPlainObject(log.changes)) {
      const itemId = toEntityId(log.changes.itemId);
      if (itemId) ids.itemIds.add(itemId);

      const partyId = toEntityId(log.changes.partyId);
      if (partyId) ids.partyIds.add(partyId);

      const supplierId = toEntityId(log.changes.supplierId);
      if (supplierId) ids.partyIds.add(supplierId);

      const categoryId = toEntityId(log.changes.categoryId);
      if (categoryId) ids.categoryIds.add(categoryId);

      const stockEntryId = toEntityId(log.changes.stockEntryId);
      if (stockEntryId) ids.stockEntryIds.add(stockEntryId);

      const invoiceId = toEntityId(log.changes.invoiceId);
      if (invoiceId) ids.invoiceIds.add(invoiceId);

      const paymentId = toEntityId(log.changes.paymentId);
      if (paymentId) ids.paymentIds.add(paymentId);

      const creditNoteId = toEntityId(log.changes.creditNoteId);
      if (creditNoteId) ids.creditNoteIds.add(creditNoteId);

      const unitId = toEntityId(log.changes.unitId);
      if (unitId) ids.unitIds.add(unitId);

      const actorUserId = toEntityId(log.changes.actorUserId);
      if (actorUserId) ids.userIds.add(actorUserId);
    }
  }

  return ids;
}

async function loadLookupMaps(businessId: number, ids: IdSetBucket): Promise<LookupMaps> {
  const lookupIds: AuditLookupIds = {
    itemIds: [...ids.itemIds],
    partyIds: [...ids.partyIds],
    categoryIds: [...ids.categoryIds],
    stockEntryIds: [...ids.stockEntryIds],
    invoiceIds: [...ids.invoiceIds],
    paymentIds: [...ids.paymentIds],
    creditNoteIds: [...ids.creditNoteIds],
    unitIds: [...ids.unitIds],
    invoiceCommunicationIds: [...ids.invoiceCommunicationIds],
    userIds: [...ids.userIds],
  };

  const {
    itemRows,
    partyRows,
    categoryRows,
    stockEntryRows,
    invoiceRows,
    paymentRows,
    creditNoteRows,
    unitRows,
    invoiceCommunicationRows,
    userRows,
  } = await auditRepository.getAuditLookupRows(businessId, lookupIds);

  const itemNames = new Map(itemRows.map((row) => [row.id, row.name]));
  const partyNames = new Map(partyRows.map((row) => [row.id, row.name]));
  const categoryNames = new Map(categoryRows.map((row) => [row.id, row.name]));
  const invoiceNumbers = new Map(invoiceRows.map((row) => [row.id, row.invoiceNumber]));
  const creditNoteNumbers = new Map(creditNoteRows.map((row) => [row.id, row.creditNoteNumber]));
  const unitLabels = new Map(unitRows.map((row) => [row.id, `${row.label} (${row.value})`]));
  const userNames = new Map(
    userRows.map((row) => {
      const fullName = [row.firstName, row.lastName].filter(Boolean).join(" ").trim();
      return [row.id, fullName || row.email];
    })
  );

  const stockEntryLabels = new Map<number, string>();
  for (const row of stockEntryRows) {
    const itemName = itemNames.get(row.itemId) ?? `Item #${row.itemId}`;
    const supplierName = row.supplierId ? partyNames.get(row.supplierId) : null;
    const supplierSuffix = supplierName ? ` | Supplier: ${supplierName}` : "";
    stockEntryLabels.set(row.id, `${itemName} | ${row.purchaseDate}${supplierSuffix}`);
  }

  const paymentLabels = new Map<number, string>();
  for (const row of paymentRows) {
    const partyName =
      row.partyId != null
        ? (partyNames.get(row.partyId) ?? `Party #${row.partyId}`)
        : "Expense (no party)";
    paymentLabels.set(row.id, `${partyName} | ${row.method} | ${row.amount}`);
  }

  const invoiceCommunicationLabels = new Map<number, string>();
  for (const row of invoiceCommunicationRows) {
    const invoiceNumber = invoiceNumbers.get(row.invoiceId) ?? `Invoice #${row.invoiceId}`;
    invoiceCommunicationLabels.set(row.id, `${invoiceNumber} | ${row.action} via ${row.channel}`);
  }

  return {
    itemNames,
    partyNames,
    categoryNames,
    stockEntryLabels,
    invoiceNumbers,
    paymentLabels,
    creditNoteNumbers,
    unitLabels,
    invoiceCommunicationLabels,
    userNames,
  };
}

function resolveResourceName(
  resourceType: string,
  resourceId: number | null,
  maps: LookupMaps
): string | null {
  if (!resourceId) return null;

  switch (resourceType) {
    case "ITEM":
    case "LOW_STOCK_THRESHOLD":
      return maps.itemNames.get(resourceId) ?? null;
    case "PARTY":
      return maps.partyNames.get(resourceId) ?? null;
    case "CATEGORY":
      return maps.categoryNames.get(resourceId) ?? null;
    case "STOCK_ENTRY":
      return maps.stockEntryLabels.get(resourceId) ?? null;
    case "INVOICE":
      return maps.invoiceNumbers.get(resourceId) ?? null;
    case "PAYMENT":
      return maps.paymentLabels.get(resourceId) ?? null;
    case "CREDIT_NOTE":
      return maps.creditNoteNumbers.get(resourceId) ?? null;
    case "UNIT":
      return maps.unitLabels.get(resourceId) ?? null;
    case "INVOICE_COMMUNICATION":
      return maps.invoiceCommunicationLabels.get(resourceId) ?? null;
    default:
      return null;
  }
}

function enrichChanges(changes: unknown, maps: LookupMaps): unknown {
  if (!isPlainObject(changes)) return changes;

  const enriched: Record<string, unknown> = { ...changes };

  const itemId = toEntityId(enriched.itemId);
  if (itemId && !enriched.itemName) {
    enriched.itemName = maps.itemNames.get(itemId) ?? `Item #${itemId}`;
  }

  const partyId = toEntityId(enriched.partyId);
  if (partyId && !enriched.partyName) {
    enriched.partyName = maps.partyNames.get(partyId) ?? `Party #${partyId}`;
  }

  const supplierId = toEntityId(enriched.supplierId);
  if (supplierId && !enriched.supplierName) {
    enriched.supplierName = maps.partyNames.get(supplierId) ?? `Party #${supplierId}`;
  }

  const categoryId = toEntityId(enriched.categoryId);
  if (categoryId && !enriched.categoryName) {
    enriched.categoryName = maps.categoryNames.get(categoryId) ?? `Category #${categoryId}`;
  }

  const stockEntryId = toEntityId(enriched.stockEntryId);
  if (stockEntryId && !enriched.stockEntryLabel) {
    enriched.stockEntryLabel =
      maps.stockEntryLabels.get(stockEntryId) ?? `Stock Entry #${stockEntryId}`;
  }

  const invoiceId = toEntityId(enriched.invoiceId);
  if (invoiceId && !enriched.invoiceNumber) {
    enriched.invoiceNumber = maps.invoiceNumbers.get(invoiceId) ?? `Invoice #${invoiceId}`;
  }

  const creditNoteId = toEntityId(enriched.creditNoteId);
  if (creditNoteId && !enriched.creditNoteNumber) {
    enriched.creditNoteNumber =
      maps.creditNoteNumbers.get(creditNoteId) ?? `Credit Note #${creditNoteId}`;
  }

  const unitId = toEntityId(enriched.unitId);
  if (unitId && !enriched.unitLabel) {
    enriched.unitLabel = maps.unitLabels.get(unitId) ?? `Unit #${unitId}`;
  }

  const actorUserId = toEntityId(enriched.actorUserId);
  if (actorUserId && !enriched.actorName) {
    enriched.actorName = maps.userNames.get(actorUserId) ?? `User #${actorUserId}`;
  }

  return enriched;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function toEntityId(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }

  return null;
}

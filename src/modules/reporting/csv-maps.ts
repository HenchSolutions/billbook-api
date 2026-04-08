import type {
  CreditNoteRegisterResponseDto,
  DebtRegisterResponseDto,
  InvoiceRegisterResponseDto,
  PayablesRegisterResponseDto,
  PayoutRegisterResponseDto,
  ReceiptRegisterResponseDto,
  ReceivablesAgingResponseDto,
  TransactionRegisterResponseDto,
} from "../../dtos/index.js";
import { isoDateTime } from "../../utils/report-csv.js";

function row(
  rec: Record<string, string | number | boolean | null | undefined>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (v === null || v === undefined) out[k] = "";
    else if (typeof v === "boolean") out[k] = v ? "true" : "false";
    else out[k] = String(v);
  }
  return out;
}

export function receiptRegisterToCsv(report: ReceiptRegisterResponseDto) {
  const headers = [
    "id",
    "receiptNumber",
    "financialYear",
    "partyId",
    "partyName",
    "partyType",
    "totalAmount",
    "allocatedAmount",
    "unallocatedAmount",
    "paymentMethod",
    "referenceNumber",
    "notes",
    "receivedAt",
    "createdAt",
  ];
  const rows = report.receipts.map((r) =>
    row({
      id: r.id,
      receiptNumber: r.receiptNumber,
      financialYear: r.financialYear,
      partyId: r.partyId,
      partyName: r.partyName,
      partyType: r.partyType,
      totalAmount: r.totalAmount,
      allocatedAmount: r.allocatedAmount,
      unallocatedAmount: r.unallocatedAmount,
      paymentMethod: r.paymentMethod,
      referenceNumber: r.referenceNumber,
      notes: r.notes,
      receivedAt: isoDateTime(r.receivedAt),
      createdAt: isoDateTime(r.createdAt),
    })
  );
  return { headers, rows };
}

export function invoiceRegisterToCsv(report: InvoiceRegisterResponseDto) {
  const headers = [
    "id",
    "invoiceNumber",
    "financialYear",
    "invoiceType",
    "partyId",
    "partyCode",
    "partyName",
    "partyType",
    "invoiceDate",
    "dueDate",
    "status",
    "subTotal",
    "totalTax",
    "totalAmount",
    "paidAmount",
    "partyConsigneeId",
    "consigneeName",
    "consigneePhone",
    "consigneeEmail",
    "consigneeAddress",
    "consigneeCity",
    "consigneeState",
    "consigneePostalCode",
    "createdAt",
  ];
  const rows = report.invoices.map((r) =>
    row({
      id: r.id,
      invoiceNumber: r.invoiceNumber,
      financialYear: r.financialYear ?? "",
      invoiceType: r.invoiceType,
      partyId: r.partyId,
      partyCode: r.partyCode,
      partyName: r.partyName,
      partyType: r.partyType,
      invoiceDate: isoDateTime(r.invoiceDate),
      dueDate: r.dueDate != null ? isoDateTime(r.dueDate) : "",
      status: r.status,
      subTotal: r.subTotal,
      totalTax: r.totalTax ?? "",
      totalAmount: r.totalAmount,
      paidAmount: r.paidAmount ?? "",
      partyConsigneeId: r.partyConsigneeId ?? "",
      consigneeName: r.consigneeName ?? "",
      consigneePhone: r.consigneePhone ?? "",
      consigneeEmail: r.consigneeEmail ?? "",
      consigneeAddress: r.consigneeAddress ?? "",
      consigneeCity: r.consigneeCity ?? "",
      consigneeState: r.consigneeState ?? "",
      consigneePostalCode: r.consigneePostalCode ?? "",
      createdAt: isoDateTime(r.createdAt),
    })
  );
  return { headers, rows };
}

export function debtRegisterToCsv(report: DebtRegisterResponseDto) {
  const headers = [
    "partyId",
    "partyName",
    "type",
    "openingBalance",
    "totalInvoiced",
    "totalPaid",
    "totalCredited",
    "outstanding",
  ];
  const rows = report.parties.map((p) =>
    row({
      partyId: p.partyId,
      partyName: p.partyName,
      type: p.type,
      openingBalance: p.openingBalance,
      totalInvoiced: p.totalInvoiced,
      totalPaid: p.totalPaid,
      totalCredited: p.totalCredited,
      outstanding: p.outstanding,
    })
  );
  return { headers, rows };
}

export function payablesRegisterToCsv(report: PayablesRegisterResponseDto) {
  const headers = [
    "partyId",
    "partyName",
    "type",
    "openingBalance",
    "totalInvoiced",
    "totalPaid",
    "totalCredited",
    "payableAmount",
  ];
  const rows = report.parties.map((p) =>
    row({
      partyId: p.partyId,
      partyName: p.partyName,
      type: p.type,
      openingBalance: p.openingBalance,
      totalInvoiced: p.totalInvoiced,
      totalPaid: p.totalPaid,
      totalCredited: p.totalCredited,
      payableAmount: p.payableAmount,
    })
  );
  return { headers, rows };
}

export function payoutRegisterToCsv(report: PayoutRegisterResponseDto) {
  const headers = [
    "id",
    "paymentNumber",
    "financialYear",
    "paymentCategory",
    "amount",
    "paymentMethod",
    "referenceNumber",
    "notes",
    "partyId",
    "partyName",
    "invoiceId",
    "payeeName",
    "expenseCategory",
    "createdAt",
  ];
  const rows = report.payouts.map((r) =>
    row({
      id: r.id,
      paymentNumber: r.paymentNumber ?? "",
      financialYear: r.financialYear ?? "",
      paymentCategory: r.paymentCategory,
      amount: r.amount,
      paymentMethod: r.paymentMethod,
      referenceNumber: r.referenceNumber,
      notes: r.notes,
      partyId: r.partyId ?? "",
      partyName: r.partyName ?? "",
      invoiceId: r.invoiceId ?? "",
      payeeName: r.payeeName ?? "",
      expenseCategory: r.expenseCategory ?? "",
      createdAt: isoDateTime(r.createdAt),
    })
  );
  return { headers, rows };
}

export function receivablesAgingToCsv(report: ReceivablesAgingResponseDto) {
  const headers = [
    "invoiceId",
    "invoiceNumber",
    "invoiceType",
    "partyId",
    "partyCode",
    "partyName",
    "invoiceDate",
    "dueDate",
    "totalAmount",
    "paidAmount",
    "dueAmount",
    "daysPastDue",
    "agingBucket",
  ];
  const rows = report.lines.map((l) =>
    row({
      invoiceId: l.invoiceId,
      invoiceNumber: l.invoiceNumber,
      invoiceType: l.invoiceType,
      partyId: l.partyId,
      partyCode: l.partyCode,
      partyName: l.partyName,
      invoiceDate: l.invoiceDate,
      dueDate: l.dueDate ?? "",
      totalAmount: l.totalAmount,
      paidAmount: l.paidAmount,
      dueAmount: l.dueAmount,
      daysPastDue: l.daysPastDue,
      agingBucket: l.agingBucket,
    })
  );
  return { headers, rows };
}

export function transactionRegisterToCsv(report: TransactionRegisterResponseDto) {
  const headers = [
    "id",
    "kind",
    "amount",
    "partyId",
    "partyName",
    "referenceType",
    "referenceId",
    "invoiceType",
    "invoiceNumber",
    "paymentCategory",
    "paymentMethod",
    "referenceNumber",
    "notes",
    "payeeName",
    "expenseCategory",
    "partyLedgerEntryId",
    "createdAt",
  ];
  const rows = report.transactions.map((r) =>
    row({
      id: r.id,
      kind: r.kind,
      amount: r.amount,
      partyId: r.partyId ?? "",
      partyName: r.partyName ?? "",
      referenceType: r.referenceType ?? "",
      referenceId: r.referenceId ?? "",
      invoiceType: r.invoiceType ?? "",
      invoiceNumber: r.invoiceNumber ?? "",
      paymentCategory: r.paymentCategory ?? "",
      paymentMethod: r.paymentMethod ?? "",
      referenceNumber: r.referenceNumber ?? "",
      notes: r.notes ?? "",
      payeeName: r.payeeName ?? "",
      expenseCategory: r.expenseCategory ?? "",
      partyLedgerEntryId: r.partyLedgerEntryId ?? "",
      createdAt: isoDateTime(r.createdAt),
    })
  );
  return { headers, rows };
}

export function creditNoteRegisterToCsv(report: CreditNoteRegisterResponseDto) {
  const headers = [
    "id",
    "creditNoteNumber",
    "amount",
    "reason",
    "status",
    "affectsInventory",
    "invoiceId",
    "invoiceNumber",
    "partyId",
    "partyName",
    "partyCode",
    "createdAt",
  ];
  const rows = report.creditNotes.map((r) =>
    row({
      id: r.id,
      creditNoteNumber: r.creditNoteNumber,
      amount: r.amount,
      reason: r.reason,
      status: r.status,
      affectsInventory: r.affectsInventory,
      invoiceId: r.invoiceId,
      invoiceNumber: r.invoiceNumber,
      partyId: r.partyId,
      partyName: r.partyName,
      partyCode: r.partyCode,
      createdAt: isoDateTime(r.createdAt),
    })
  );
  return { headers, rows };
}

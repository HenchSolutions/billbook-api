import { type InferSelectModel } from "drizzle-orm";
import {
  creditNoteAllocations,
  creditNotes,
  invoices,
  invoiceItems,
  parties,
  payments,
  receiptAllocations,
  receipts,
} from "../db/schema/index.js";
import { moneyCompare, moneyIsZero, moneySubtract, toMoneyString } from "../utils/money.js";

type InvoiceRow = InferSelectModel<typeof invoices>;
type InvoiceItemRow = InferSelectModel<typeof invoiceItems>;
type PaymentRow = InferSelectModel<typeof payments>;
type PartyRow = InferSelectModel<typeof parties>;
type InvoiceItemWithRelations = InvoiceItemRow & {
  item?: {
    name: string;
    hsn_code: string | null;
    sac_code: string | null;
  } | null;
};
type InvoiceRowWithParty = InvoiceRow & {
  party?: PartyRow;
};
type InvoiceWithRelations = InvoiceRowWithParty & {
  items?: InvoiceItemWithRelations[];
  payments?: PaymentRow[];
};

export interface InvoiceItemResponseDto {
  id: number;
  itemId: number | null;
  stockEntryId: number | null;
  /** Catalog name or vendor `itemName` stored on the line. */
  itemName: string | null;
  hsnCode: string | null;
  sacCode: string | null;
  quantity: string;
  unitPrice: string;
  /** Purchase lines: per-unit selling/list price excl. line GST (nullable on sale lines). */
  sellingPrice: string | null;
  /** SALE_RETURN / PURCHASE_RETURN: original line id when linked to source invoice. */
  sourceInvoiceItemId: number | null;
  discountPercent: string | null;
  discountAmount: string | null;
  lineTotal: string;
  cgstRate: string | null;
  sgstRate: string | null;
  igstRate: string | null;
  cgstAmount: string | null;
  sgstAmount: string | null;
  igstAmount: string | null;
  createdAt: Date;
  /**
   * Finalized SALE_INVOICE / PURCHASE_INVOICE only: qty already returned (finalized returns) against this line.
   */
  quantityAlreadyReturned?: string | null;
  /**
   * Finalized SALE_INVOICE / PURCHASE_INVOICE only: max qty still returnable on this line (`quantity` − already returned).
   */
  quantityReturnableRemaining?: string | null;
}

export interface PaymentResponseDto {
  id: number;
  invoiceId: number;
  amount: string;
  paymentMethod: string;
  referenceNumber: string | null;
  notes: string | null;
  createdAt: Date;
}

/** Invoice detail payment row: legacy inbound, receipt allocation, credit note allocation, or sale-return refund voucher. */
export interface InvoicePaymentLineDto extends PaymentResponseDto {
  source: "LEGACY_PAYMENT" | "RECEIPT_ALLOCATION" | "CREDIT_NOTE_ALLOCATION" | "OUTBOUND_REFUND";
  receiptId: number | null;
  receiptNumber: string | null;
  creditNoteId: number | null;
  creditNoteNumber: string | null;
  /** Outbound voucher no. (e.g. PAY-000001) when source is OUTBOUND_REFUND */
  outboundPaymentNumber?: string | null;
  /** The day the money moved; `createdAt` is when it was typed in. */
  paidAt: Date;
}

export interface InvoiceResponseDto {
  id: number;
  businessId: number;
  invoiceNumber: string;
  financialYear: string | null;
  invoiceType: string;
  partyId: number;
  partyConsigneeId: number | null;
  partyName: string | null;
  /** Helps frontend label customer/vendor based on invoice type. */
  partyRoleLabel: "Customer" | "Vendor";
  /** Helps frontend label address section based on invoice type. */
  addressRoleLabel: "Delivery Address" | "Vendor Address";
  partyType: string | null;
  partyPhone: string | null;
  partyGstin: string | null;
  consigneeName: string | null;
  consigneePhone: string | null;
  consigneeEmail: string | null;
  consigneeAddress: string | null;
  consigneeCity: string | null;
  consigneeState: string | null;
  consigneePostalCode: string | null;
  invoiceDate: Date;
  dueDate: Date | null;
  /** Vendor's original bill no. (purchase documents); mirrors physical invoice from supplier. */
  originalBillNumber: string | null;
  /** Date on vendor's original bill. */
  originalBillDate: Date | null;
  /** Payment terms in days (vendor); informational alongside dueDate. */
  paymentTermsDays: number | null;
  status: string;
  subTotal: string;
  discountAmount: string | null;
  discountPercent: string | null;
  roundOffAmount: string | null;
  cgstAmount: string | null;
  sgstAmount: string | null;
  igstAmount: string | null;
  totalTax: string | null;
  totalAmount: string;
  paidAmount: string | null;
  notes: string | null;
  /** Optional document-level margin % (e.g. purchase bills). */
  sellingPriceMarginPercent: string | null;
  /** SALE_RETURN / PURCHASE_RETURN: original invoice id when linked (quantity caps). */
  sourceInvoiceId: number | null;
  /** SALE_INVOICE: saved bank account shown on PDF for payment instructions. */
  businessBankAccountId: number | null;
  storagePath: string | null;
  finalizedAt: Date | null;
  deletedAt: Date | null;
  /** Present when status is CANCELLED (draft cancellation). */
  cancellationReason: string | null;
  createdAt: Date;
  updatedAt: Date;

  isOverdue: boolean;
  overdueDays: number;
  dueAmount: string;
}

export interface InvoiceDetailResponseDto extends InvoiceResponseDto {
  items: InvoiceItemResponseDto[];
  payments: InvoicePaymentLineDto[];
}

export function toInvoiceItemResponseDto(item: InvoiceItemWithRelations): InvoiceItemResponseDto {
  return {
    id: item.id,
    itemId: item.item_id,
    stockEntryId: item.stock_entry_id,
    itemName: item.item?.name ?? item.line_description ?? null,
    hsnCode: item.item?.hsn_code ?? item.line_hsn_code ?? null,
    sacCode: item.item?.sac_code ?? item.line_sac_code ?? null,
    quantity: item.quantity,
    unitPrice: item.unit_price,
    sellingPrice: item.selling_price != null ? toMoneyString(item.selling_price) : null,
    sourceInvoiceItemId: item.source_invoice_item_id,
    discountPercent: item.discount_percent,
    discountAmount: item.discount_amount,
    lineTotal: item.line_total,
    cgstRate: item.cgst_rate,
    sgstRate: item.sgst_rate,
    igstRate: item.igst_rate,
    cgstAmount: item.cgst_amount,
    sgstAmount: item.sgst_amount,
    igstAmount: item.igst_amount,
    createdAt: item.created_at,
  };
}

export function toPaymentResponseDto(payment: PaymentRow): PaymentResponseDto {
  return {
    id: payment.id,
    invoiceId: payment.invoice_id as number,
    amount: payment.amount,
    paymentMethod: payment.payment_method,
    referenceNumber: payment.reference_number,
    notes: payment.notes,
    createdAt: payment.created_at,
  };
}

export function toInvoiceResponseDto(invoice: InvoiceRowWithParty): InvoiceResponseDto {
  const totalAmount = toMoneyString(invoice.total_amount);
  const paidAmount = toMoneyString(invoice.paid_amount);
  const rawDueAmount = moneySubtract(totalAmount, paidAmount);
  const dueAmount = moneyCompare(rawDueAmount, "0.00") < 0 ? "0.00" : rawDueAmount;

  const isFinal = invoice.status === "FINAL";
  const hasDueDate = !!invoice.due_date;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDate = invoice.due_date ? new Date(invoice.due_date) : null;
  if (dueDate) dueDate.setHours(0, 0, 0, 0);

  const isOverdue =
    isFinal &&
    hasDueDate &&
    !!dueDate &&
    dueDate.getTime() < today.getTime() &&
    !moneyIsZero(dueAmount);

  const overdueDays =
    isOverdue && dueDate
      ? Math.max(0, Math.floor((today.getTime() - dueDate.getTime()) / (24 * 60 * 60 * 1000)))
      : 0;

  const isSale = invoice.invoice_type.startsWith("SALE");
  return {
    id: invoice.id,
    businessId: invoice.business_id,
    invoiceNumber: invoice.invoice_number,
    financialYear: invoice.financial_year,
    invoiceType: invoice.invoice_type,
    partyId: invoice.party_id,
    partyConsigneeId: invoice.party_consignee_id,
    partyName: invoice.party?.name ?? null,
    partyRoleLabel: isSale ? "Customer" : "Vendor",
    addressRoleLabel: isSale ? "Delivery Address" : "Vendor Address",
    partyType: invoice.party?.type ?? null,
    partyPhone: invoice.party?.phone ?? null,
    partyGstin: invoice.party?.gstin ?? null,
    consigneeName: invoice.consignee_name ?? null,
    consigneePhone: invoice.consignee_phone ?? null,
    consigneeEmail: invoice.consignee_email ?? null,
    consigneeAddress: invoice.consignee_address ?? null,
    consigneeCity: invoice.consignee_city ?? null,
    consigneeState: invoice.consignee_state ?? null,
    consigneePostalCode: invoice.consignee_postal_code ?? null,
    invoiceDate: invoice.invoice_date,
    dueDate: invoice.due_date,
    originalBillNumber: invoice.original_bill_number ?? null,
    originalBillDate: invoice.original_bill_date ?? null,
    paymentTermsDays: invoice.payment_terms_days ?? null,
    status: invoice.status,
    subTotal: invoice.sub_total,
    discountAmount: invoice.discount_amount,
    discountPercent: invoice.discount_percent,
    roundOffAmount: invoice.round_off_amount,
    cgstAmount: invoice.cgst_amount,
    sgstAmount: invoice.sgst_amount,
    igstAmount: invoice.igst_amount,
    totalTax: invoice.total_tax,
    totalAmount: invoice.total_amount,
    paidAmount: invoice.paid_amount,
    notes: invoice.notes,
    sellingPriceMarginPercent:
      invoice.selling_price_margin_percent != null
        ? toMoneyString(invoice.selling_price_margin_percent)
        : null,
    sourceInvoiceId: invoice.source_invoice_id ?? null,
    businessBankAccountId: invoice.business_bank_account_id ?? null,
    storagePath: invoice.storage_path,
    finalizedAt: invoice.finalized_at,
    deletedAt: invoice.deleted_at,
    cancellationReason: invoice.cancellation_reason ?? null,
    createdAt: invoice.created_at,
    updatedAt: invoice.updated_at,

    isOverdue,
    overdueDays,
    dueAmount: isFinal ? dueAmount : "0.00",
  };
}

type ReceiptAllocRow = {
  allocation: InferSelectModel<typeof receiptAllocations>;
  receipt: InferSelectModel<typeof receipts>;
};

type CreditNoteAllocRow = {
  allocation: InferSelectModel<typeof creditNoteAllocations>;
  creditNote: InferSelectModel<typeof creditNotes>;
};

export function mergeInvoicePaymentLines(
  invoice: InvoiceWithRelations,
  receiptRows: ReceiptAllocRow[],
  creditNoteRows: CreditNoteAllocRow[] = []
): InvoicePaymentLineDto[] {
  const fromPayments: InvoicePaymentLineDto[] = (invoice.payments || [])
    .filter((p) => !p.cancelled_at)
    .map((p) => {
      if (p.payment_category === "SALE_RETURN_REFUND") {
        return {
          id: p.id,
          invoiceId: p.invoice_id as number,
          amount: p.amount,
          paymentMethod: p.payment_method,
          referenceNumber: p.reference_number,
          notes: p.notes,
          createdAt: p.created_at,
          paidAt: p.paid_at,
          source: "OUTBOUND_REFUND",
          receiptId: null,
          receiptNumber: null,
          creditNoteId: null,
          creditNoteNumber: null,
          outboundPaymentNumber: p.payment_number ?? null,
        };
      }
      return {
        ...toPaymentResponseDto(p),
        paidAt: p.paid_at,
        source: "LEGACY_PAYMENT",
        receiptId: null,
        receiptNumber: null,
        creditNoteId: null,
        creditNoteNumber: null,
      };
    });
  const fromReceipt: InvoicePaymentLineDto[] = receiptRows.map((r) => ({
    id: r.allocation.id,
    invoiceId: r.allocation.invoice_id,
    amount: r.allocation.amount,
    paymentMethod: r.receipt.payment_method,
    referenceNumber: r.receipt.reference_number,
    notes: r.receipt.notes,
    createdAt: r.allocation.created_at,
    paidAt: r.receipt.received_at,
    source: "RECEIPT_ALLOCATION",
    receiptId: r.receipt.id,
    receiptNumber: r.receipt.receipt_number,
    creditNoteId: null,
    creditNoteNumber: null,
  }));
  const fromCreditNote: InvoicePaymentLineDto[] = creditNoteRows.map((r) => ({
    id: r.allocation.id,
    invoiceId: r.allocation.invoice_id,
    amount: r.allocation.amount,
    paymentMethod: "CREDIT_NOTE",
    referenceNumber: r.creditNote.credit_note_number,
    notes: r.creditNote.reason,
    createdAt: r.allocation.created_at,
    paidAt: r.allocation.created_at,
    source: "CREDIT_NOTE_ALLOCATION",
    receiptId: null,
    receiptNumber: null,
    creditNoteId: r.creditNote.id,
    creditNoteNumber: r.creditNote.credit_note_number,
  }));
  return [...fromPayments, ...fromReceipt, ...fromCreditNote].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

export function toInvoiceDetailResponseDto(
  invoice: InvoiceWithRelations,
  receiptAllocationRows: ReceiptAllocRow[] = [],
  returnEligibilityByLineId?: Map<
    number,
    { quantityAlreadyReturned: string; quantityReturnableRemaining: string }
  > | null,
  creditNoteAllocationRows: CreditNoteAllocRow[] = []
): InvoiceDetailResponseDto {
  return {
    ...toInvoiceResponseDto(invoice),
    items: (invoice.items || []).map((item) => {
      const base = toInvoiceItemResponseDto(item);
      const e = returnEligibilityByLineId?.get(item.id);
      if (!e) return base;
      return {
        ...base,
        quantityAlreadyReturned: e.quantityAlreadyReturned,
        quantityReturnableRemaining: e.quantityReturnableRemaining,
      };
    }),
    payments: mergeInvoicePaymentLines(invoice, receiptAllocationRows, creditNoteAllocationRows),
  };
}

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

interface InvoicePdfBusiness {
  name: string;
  gstin?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

interface InvoicePdfParty {
  name: string;
  gstin?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

interface InvoicePdfItem {
  name: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
  taxTotal: string;
}

interface InvoicePdfData {
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate?: Date | null;
  business: InvoicePdfBusiness;
  party: InvoicePdfParty;
  items: InvoicePdfItem[];
  subTotal: string;
  discountAmount: string | null;
  discountPercent: string | null;
  totalTax: string | null;
  totalAmount: string;
  paidAmount: string | null;
  notes?: string | null;
}

const PAGE_WIDTH = 595.28; // A4 width in points
const PAGE_HEIGHT = 841.89; // A4 height in points
const MARGIN = 50;

// Typography system
const FONT_SIZE = {
  companyName: 18,
  invoiceTitle: 20,
  sectionHeader: 11,
  tableHeader: 9,
  tableRow: 9,
  totalsLabel: 9,
  grandTotal: 12,
  footer: 8,
  invoiceNumber: 11,
  metadata: 9,
};

function formatDate(value?: Date | null): string {
  if (!value) return "-";
  const yyyy = value.getFullYear();
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  const dd = String(value.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatAddress(
  address?: string | null,
  city?: string | null,
  state?: string | null,
  postalCode?: string | null
): string {
  const parts = [address, city, state, postalCode].filter(Boolean);
  return parts.length ? parts.join(", ") : "-";
}

export async function renderInvoicePdf(data: InvoicePdfData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const colorPrimary = rgb(0.12, 0.18, 0.3);
  const colorLight = rgb(0.95, 0.96, 0.98);
  const colorBorder = rgb(0.85, 0.86, 0.88);
  const colorRowAlt = rgb(0.98, 0.98, 0.99);
  const colorTotalsBox = rgb(0.93, 0.94, 0.96);

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const drawTextAt = (
    text: string,
    x: number,
    yPos: number,
    size: number,
    options?: { bold?: boolean; color?: number[] }
  ) => {
    const fontToUse = options?.bold ? fontBold : font;
    const color = options?.color
      ? rgb(options.color[0], options.color[1], options.color[2])
      : rgb(0, 0, 0);
    page.drawText(text, { x, y: yPos, size, font: fontToUse, color });
  };

  const drawRightText = (
    text: string,
    rightX: number,
    yPos: number,
    size: number,
    options?: { bold?: boolean; color?: number[] }
  ) => {
    const fontToUse = options?.bold ? fontBold : font;
    const width = fontToUse.widthOfTextAtSize(text, size);
    drawTextAt(text, rightX - width, yPos, size, options);
  };

  const truncateText = (text: string, maxWidth: number, size: number) => {
    if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
    let truncated = text;
    while (truncated.length > 0 && font.widthOfTextAtSize(`${truncated}...`, size) > maxWidth) {
      truncated = truncated.slice(0, -1);
    }
    return `${truncated}...`;
  };

  const ensureSpace = (height: number) => {
    if (y - height < MARGIN) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
      drawTableHeader();
    }
  };

  const drawSectionTitle = (label: string, x: number, yPos: number) => {
    drawTextAt(label, x, yPos, FONT_SIZE.sectionHeader, { bold: true, color: [0.2, 0.25, 0.35] });
  };

  const tableHeaderHeight = 22;
  const rowHeight = 20;
  const colItemX = MARGIN + 8;
  const colQtyRightX = MARGIN + 290;
  const colUnitRightX = MARGIN + 370;
  const colTaxRightX = MARGIN + 455;
  const colTotalRightX = PAGE_WIDTH - MARGIN - 8;

  const drawTableHeader = () => {
    // Table header with stronger separation
    page.drawRectangle({
      x: MARGIN,
      y: y - tableHeaderHeight + 4,
      width: PAGE_WIDTH - MARGIN * 2,
      height: tableHeaderHeight,
      color: colorLight,
      borderColor: colorBorder,
      borderWidth: 0.5,
    });
    drawTextAt("Item", colItemX, y - 11, FONT_SIZE.tableHeader, { bold: true });
    drawRightText("Qty", colQtyRightX, y - 11, FONT_SIZE.tableHeader, { bold: true });
    drawRightText("Unit", colUnitRightX, y - 11, FONT_SIZE.tableHeader, { bold: true });
    drawRightText("Tax", colTaxRightX, y - 11, FONT_SIZE.tableHeader, { bold: true });
    drawRightText("Total", colTotalRightX, y - 11, FONT_SIZE.tableHeader, { bold: true });
    y -= tableHeaderHeight + 4;
  };

  // Header band - refined and compact
  const headerHeight = 56;
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - headerHeight,
    width: PAGE_WIDTH,
    height: headerHeight,
    color: colorPrimary,
  });
  const headerY = PAGE_HEIGHT - 32;
  drawTextAt(data.business.name || "Invoice", MARGIN, headerY, FONT_SIZE.companyName, {
    bold: true,
    color: [1, 1, 1],
  });
  // "INVOICE" title with invoice number below it
  const invoiceTitleX = PAGE_WIDTH - MARGIN;
  drawRightText("INVOICE", invoiceTitleX, headerY + 4, FONT_SIZE.invoiceTitle, {
    bold: true,
    color: [1, 1, 1],
  });
  drawRightText(`#${data.invoiceNumber}`, invoiceTitleX, headerY - 10, FONT_SIZE.invoiceNumber, {
    color: [0.9, 0.9, 0.9],
  });

  y = PAGE_HEIGHT - headerHeight - 20;

  // Invoice metadata box - clean and minimal
  const metaBoxWidth = 180;
  const metaBoxHeight = 50;
  const metaX = PAGE_WIDTH - MARGIN - metaBoxWidth;
  const metaY = y - metaBoxHeight + 8;
  page.drawRectangle({
    x: metaX,
    y: metaY,
    width: metaBoxWidth,
    height: metaBoxHeight,
    color: colorLight,
    borderColor: colorBorder,
    borderWidth: 0.5,
  });
  drawTextAt(
    `Invoice Date: ${formatDate(data.invoiceDate)}`,
    metaX + 12,
    metaY + 30,
    FONT_SIZE.metadata,
    {
      color: [0.3, 0.3, 0.3],
    }
  );
  drawTextAt(`Due Date: ${formatDate(data.dueDate)}`, metaX + 12, metaY + 14, FONT_SIZE.metadata, {
    color: [0.3, 0.3, 0.3],
  });

  // Bill to/from blocks - refined with light background and minimal borders
  const colGap = 16;
  const blockWidth = (PAGE_WIDTH - MARGIN * 2 - colGap) / 2;
  const blockHeight = 84;
  const blockPadding = 14;
  const leftX = MARGIN;
  const rightX = MARGIN + blockWidth + colGap;
  const blockY = metaY - blockHeight - 16;

  // Left block: Bill From
  page.drawRectangle({
    x: leftX,
    y: blockY,
    width: blockWidth,
    height: blockHeight,
    color: colorLight,
    borderColor: colorBorder,
    borderWidth: 0.5,
  });

  // Right block: Bill To
  page.drawRectangle({
    x: rightX,
    y: blockY,
    width: blockWidth,
    height: blockHeight,
    color: colorLight,
    borderColor: colorBorder,
    borderWidth: 0.5,
  });

  // Bill From content
  drawSectionTitle("Bill From", leftX + blockPadding, blockY + blockHeight - 20);
  drawTextAt(
    data.business.name,
    leftX + blockPadding,
    blockY + blockHeight - 36,
    FONT_SIZE.sectionHeader,
    { bold: true }
  );
  drawTextAt(
    `GSTIN: ${data.business.gstin ?? "-"}`,
    leftX + blockPadding,
    blockY + blockHeight - 51,
    FONT_SIZE.metadata - 0.5,
    {
      color: [0.4, 0.4, 0.4],
    }
  );
  drawTextAt(
    formatAddress(
      data.business.address,
      data.business.city,
      data.business.state,
      data.business.postalCode
    ),
    leftX + blockPadding,
    blockY + blockHeight - 66,
    FONT_SIZE.metadata - 0.5,
    { color: [0.4, 0.4, 0.4] }
  );

  // Bill To content
  drawSectionTitle("Bill To", rightX + blockPadding, blockY + blockHeight - 20);
  drawTextAt(
    data.party.name,
    rightX + blockPadding,
    blockY + blockHeight - 36,
    FONT_SIZE.sectionHeader,
    { bold: true }
  );
  drawTextAt(
    `GSTIN: ${data.party.gstin ?? "-"}`,
    rightX + blockPadding,
    blockY + blockHeight - 51,
    FONT_SIZE.metadata - 0.5,
    {
      color: [0.4, 0.4, 0.4],
    }
  );
  drawTextAt(
    formatAddress(data.party.address, data.party.city, data.party.state, data.party.postalCode),
    rightX + blockPadding,
    blockY + blockHeight - 66,
    FONT_SIZE.metadata - 0.5,
    { color: [0.4, 0.4, 0.4] }
  );

  y = blockY - 24;
  drawTableHeader();

  // Items table with alternating row backgrounds and separators
  for (let i = 0; i < data.items.length; i++) {
    const item = data.items[i];
    ensureSpace(rowHeight + 6);

    // Alternating row background
    if (i % 2 === 1) {
      page.drawRectangle({
        x: MARGIN,
        y: y - rowHeight + 4,
        width: PAGE_WIDTH - MARGIN * 2,
        height: rowHeight,
        color: colorRowAlt,
      });
    }

    const itemName = truncateText(item.name, colQtyRightX - colItemX - 16, FONT_SIZE.tableRow);
    drawTextAt(itemName, colItemX, y - 6, FONT_SIZE.tableRow);
    drawRightText(item.quantity, colQtyRightX, y - 6, FONT_SIZE.tableRow, {
      color: [0.1, 0.1, 0.1],
    });
    drawRightText(item.unitPrice, colUnitRightX, y - 6, FONT_SIZE.tableRow, {
      color: [0.1, 0.1, 0.1],
    });
    drawRightText(item.taxTotal, colTaxRightX, y - 6, FONT_SIZE.tableRow, {
      color: [0.1, 0.1, 0.1],
    });
    drawRightText(item.lineTotal, colTotalRightX, y - 6, FONT_SIZE.tableRow, {
      bold: true,
      color: [0.1, 0.1, 0.1],
    });

    y -= rowHeight;

    // Subtle row separator line
    page.drawLine({
      start: { x: MARGIN, y: y + 4 },
      end: { x: PAGE_WIDTH - MARGIN, y: y + 4 },
      thickness: 0.3,
      color: colorBorder,
    });
  }

  y -= 12;
  const totalsBoxWidth = 240;
  const totalsBoxHeight = 116;
  const totalsX = PAGE_WIDTH - MARGIN - totalsBoxWidth;
  const totalsY = y - totalsBoxHeight + 6;

  // Totals box with emphasis - darker background for importance
  page.drawRectangle({
    x: totalsX,
    y: totalsY,
    width: totalsBoxWidth,
    height: totalsBoxHeight,
    color: colorTotalsBox,
    borderColor: colorBorder,
    borderWidth: 0.5,
  });

  const totalsLabelX = totalsX + 14;
  const totalsValueX = totalsX + totalsBoxWidth - 14;
  let totalsYCursor = totalsY + totalsBoxHeight - 18;

  const drawTotalsLine = (
    label: string,
    value: string,
    bold = false,
    size = FONT_SIZE.totalsLabel
  ) => {
    drawTextAt(label, totalsLabelX, totalsYCursor, size, { color: [0.3, 0.3, 0.3] });
    drawRightText(value, totalsValueX, totalsYCursor, size, { bold });
    totalsYCursor -= 16;
  };

  drawTotalsLine("Subtotal", data.subTotal);
  drawTotalsLine(`Discount (${data.discountPercent ?? "0"}%)`, data.discountAmount ?? "0.00");
  drawTotalsLine("Total Tax", data.totalTax ?? "0.00");

  // Divider line before grand total
  totalsYCursor -= 4;
  page.drawLine({
    start: { x: totalsLabelX, y: totalsYCursor },
    end: { x: totalsValueX, y: totalsYCursor },
    thickness: 1,
    color: colorBorder,
  });
  totalsYCursor -= 10;

  // Grand total with emphasis
  drawTextAt("Total", totalsLabelX, totalsYCursor, FONT_SIZE.totalsLabel + 1, {
    bold: true,
    color: [0.1, 0.1, 0.1],
  });
  drawRightText(data.totalAmount, totalsValueX, totalsYCursor, FONT_SIZE.grandTotal, {
    bold: true,
    color: [0.1, 0.1, 0.1],
  });
  totalsYCursor -= 16;

  drawTotalsLine("Paid", data.paidAmount ?? "0.00");

  if (data.notes) {
    y = totalsY - 20;
    drawSectionTitle("Notes", MARGIN, y);
    y -= 16;
    drawTextAt(data.notes, MARGIN, y, FONT_SIZE.metadata, { color: [0.3, 0.3, 0.3] });
  }

  // Professional footer text
  const footerText = "This is a system-generated invoice and does not require a signature.";
  const footerWidth = font.widthOfTextAtSize(footerText, FONT_SIZE.footer);
  const footerX = (PAGE_WIDTH - footerWidth) / 2;
  drawTextAt(footerText, footerX, MARGIN - 18, FONT_SIZE.footer, { color: [0.5, 0.5, 0.5] });

  return pdfDoc.save();
}

/** Styles paired with `DEFAULT_INVOICE_HTML_TEMPLATE` in `default-html.template.ts`. */

export const DEFAULT_INVOICE_CSS_TEMPLATE = String.raw`
@page {
  size: A4 portrait;
  margin: 12mm;
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  font-family: Inter, "Segoe UI", Arial, Helvetica, sans-serif;
  color: #0f172a;
  font-size: 12px;
  line-height: 1.35;
  background: #e8edf4;
  min-height: 100vh;
}
/* Document “sheet”: readable width like A4, centered — not edge-to-edge on large screens */
.invoice-page {
  max-width: 210mm;
  width: 100%;
  margin: 24px auto 40px;
  padding: 28px 32px 36px;
  background: #ffffff;
  border: 1px solid #cdd6e4;
  border-radius: 6px;
  box-shadow: 0 10px 40px rgba(15, 23, 42, 0.1);
}
@media print {
  html,
  body {
    background: #ffffff;
    min-height: auto;
    margin: 0;
    padding: 0;
    width: 100%;
  }
  .invoice-page {
    max-width: none;
    width: 100%;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 0;
    box-shadow: none;
  }
}
@media screen and (max-width: 640px) {
  body {
    padding: 0 10px;
  }
  .invoice-page {
    margin: 12px auto 24px;
    padding: 20px 16px 28px;
  }
}
.topbar {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
  color: #ffffff;
  border-radius: 12px;
  padding: 18px;
  margin-bottom: 14px;
  border: 1px solid #1f2a3e;
}
.topbar-left {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  min-width: 0;
  flex: 1;
}
.logo-wrap {
  flex-shrink: 0;
}
.logo-img {
  display: block;
  max-height: 52px;
  max-width: 140px;
  width: auto;
  height: auto;
  object-fit: contain;
}
.topbar-brand-block {
  min-width: 0;
}
.address-line {
  margin-top: 6px;
  line-height: 1.35;
  max-width: 42ch;
}
.brand {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.2px;
}
.doc-title {
  font-size: 21px;
  font-weight: 700;
  text-align: right;
}
.doc-no {
  margin-top: 5px;
  color: #d1d5db;
  text-align: right;
  font-size: 12px;
}
.muted {
  margin-top: 4px;
  color: #cbd5e1;
  font-size: 11px;
}
.badge {
  margin-top: 8px;
  display: inline-block;
  border-radius: 999px;
  background: #dcfce7;
  color: #166534;
  padding: 5px 12px;
  font-weight: 700;
  font-size: 11px;
  border: 1px solid #bbf7d0;
}
.right {
  text-align: right;
}
.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}
.party-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 12px;
}
.purchase-meta {
  margin-bottom: 12px;
}
.card {
  border: 1px solid #dbe2ea;
  background: #f8fafc;
  border-radius: 10px;
  padding: 11px;
  box-shadow: 0 1px 0 rgba(15, 23, 42, 0.03);
}
.meta-card {
  background: #f1f5f9;
}
.card h3 {
  margin: 0 0 8px 0;
  font-size: 11px;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: #475569;
}
.card p {
  margin: 0 0 4px 0;
  color: #334155;
}
.card .name {
  font-weight: 700;
  color: #0f172a;
  font-size: 13px;
  margin-bottom: 5px;
}
.label {
  font-size: 10px;
  color: #64748b;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.value {
  margin-top: 4px;
  font-weight: 700;
  font-size: 13px;
  color: #0f172a;
}
.meta-pair {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}
.meta-pair span {
  color: #64748b;
}
.meta-pair strong {
  color: #0f172a;
}
.table-wrap {
  border: 1px solid #dbe2ea;
  border-radius: 10px;
  overflow: hidden;
  margin-bottom: 12px;
  background: #ffffff;
}
.table-title {
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  padding: 9px 10px;
  font-size: 11px;
  color: #475569;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;
}
table {
  width: 100%;
  border-collapse: collapse;
}
thead th {
  background: #f1f5f9;
  border-bottom: 1px solid #dbe2ea;
  text-align: right;
  padding: 9px 8px;
  font-size: 10px;
  color: #475569;
  letter-spacing: 0.3px;
  text-transform: uppercase;
}
th.left,
td.left {
  text-align: left;
}
tbody td {
  border-bottom: 1px solid #edf2f7;
  padding: 9px 8px;
  text-align: right;
  vertical-align: top;
  color: #0f172a;
}
tbody tr:nth-child(even) td {
  background: #fcfdff;
}
.item-name {
  font-weight: 600;
}
.item-code {
  margin-top: 2px;
  font-size: 11px;
  color: #6b7280;
}
.bottom-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 12px;
}
.row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 7px;
  align-items: baseline;
}
.row.less span {
  color: #64748b;
}
.totals hr {
  border: 0;
  border-top: 1px solid #cbd5e1;
  margin: 10px 0;
}
.grand {
  font-size: 14px;
  font-weight: 700;
}
.due {
  margin-top: 2px;
  padding: 7px 8px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 8px;
}
.notes {
  margin-bottom: 12px;
  padding: 10px 11px;
  border: 1px dashed #cbd5e1;
  border-radius: 10px;
  background: #f8fafc;
}
.notes h3 {
  margin: 0 0 6px 0;
  font-size: 11px;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: #475569;
}
.notes-body {
  margin: 0;
  color: #334155;
  line-height: 1.5;
  font-size: 12px;
}
.signature-row {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 14px;
}
.signature-block {
  text-align: center;
  min-width: 180px;
  max-width: 240px;
}
.signature-img {
  display: block;
  margin: 0 auto 6px;
  max-height: 56px;
  max-width: 200px;
  width: auto;
  height: auto;
  object-fit: contain;
}
.signatory-line {
  border-top: 1px solid #94a3b8;
  margin: 0 0 4px 0;
}
.signatory-label {
  font-size: 10px;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.4px;
}
.signatory-business {
  font-size: 11px;
  color: #334155;
  font-weight: 600;
  margin-top: 2px;
}
.payment-bank {
  margin-bottom: 14px;
  padding: 12px 14px;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  background: #f8fafc;
}
.payment-bank h3 {
  margin: 0 0 8px 0;
  font-size: 11px;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: #475569;
}
.payment-bank-line {
  margin: 0 0 4px 0;
  color: #0f172a;
  font-size: 12px;
  line-height: 1.45;
}
footer .footer-site {
  margin-bottom: 6px;
  color: #475569;
  word-break: break-all;
}
footer {
  margin-top: 22px;
  border-top: 1px solid #dbe2ea;
  padding-top: 9px;
  font-size: 10px;
  color: #64748b;
}
footer .footer-legal {
  margin: 0;
}
`;

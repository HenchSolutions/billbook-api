/** Built-in Handlebars HTML for invoice PDF preview / stored HTML documents. */

export const DEFAULT_INVOICE_HTML_TEMPLATE = String.raw`
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{{documentTitle}} - {{invoiceNumber}}</title>
    <style>
      {{{styles}}}
    </style>
  </head>
  <body>
    <div class="invoice-page">
      <header class="topbar">
        <div class="topbar-left">
          {{#if business.logoUrl}}
            <div class="logo-wrap">
              <img class="logo-img" src="{{business.logoUrl}}" alt="" />
            </div>
          {{/if}}
          <div class="topbar-brand-block">
            <div class="brand">{{business.name}}</div>
            <div class="muted">GSTIN: {{business.gstinOrDash}}</div>
            <div class="muted">{{business.contactOrDash}}</div>
            {{#if business.showAddressInHeader}}
              <div class="muted address-line">{{business.addressOrDash}}</div>
            {{/if}}
          </div>
        </div>
        <div class="right">
          <div class="doc-title">{{documentTitle}}</div>
          <div class="doc-no">#{{invoiceNumber}}</div>
          {{#if isPaid}}
            <span class="badge">PAID</span>
          {{/if}}
        </div>
      </header>

      <section class="meta-grid">
        <div class="card meta-card">
          <div class="label">{{#if isReturnDoc}}Date{{else}}Invoice Date{{/if}}</div>
          <div class="value">{{invoiceDate}}</div>
        </div>
        {{#if sourceInvoice}}
          <div class="card meta-card">
            <div class="label">Against Invoice</div>
            <div class="value">{{sourceInvoice.number}}, {{sourceInvoice.date}}</div>
          </div>
        {{/if}}
        {{#unless isReturnDoc}}
          <div class="card meta-card">
            <div class="label">Due Date</div>
            <div class="value">{{dueDate}}</div>
          </div>
        {{/unless}}
      </section>

      <section class="party-grid">
        <div class="card">
          <h3>{{fromCard.title}}</h3>
          <p class="name">{{fromCard.name}}</p>
          <p>GSTIN: {{fromCard.gstinOrDash}}</p>
          <p>{{fromCard.contactOrDash}}</p>
          <p>{{fromCard.addressOrDash}}</p>
        </div>
        <div class="card">
          <h3>{{toCard.title}}</h3>
          <p class="name">{{toCard.name}}</p>
          <p>GSTIN: {{toCard.gstinOrDash}}</p>
          <p>{{toCard.contactOrDash}}</p>
          <p>{{toCard.addressOrDash}}</p>
        </div>
        {{#if showShipping}}
          <div class="card">
            <h3>Shipping Address</h3>
            <p class="name">{{shipping.name}}</p>
            <p>GSTIN: {{shipping.gstinOrDash}}</p>
            <p>{{shipping.contactOrDash}}</p>
            <p>{{shipping.addressOrDash}}</p>
          </div>
        {{/if}}
      </section>

      {{#if showPurchaseMeta}}
        <section class="purchase-meta">
          <div class="card">
            <h3>Purchase Reference</h3>
            <div class="meta-pair">
              <span>Original Bill No.</span>
              <strong>{{purchaseMeta.originalBillNumber}}</strong>
            </div>
            <div class="meta-pair">
              <span>Original Bill Date</span>
              <strong>{{purchaseMeta.originalBillDate}}</strong>
            </div>
            <div class="meta-pair">
              <span>Payment Terms (Days)</span>
              <strong>{{purchaseMeta.paymentTermsDays}}</strong>
            </div>
          </div>
        </section>
      {{/if}}

      <section class="table-wrap">
        <div class="table-title">Particulars</div>
        <table>
          <thead>
            <tr>
              <th class="left">Description</th>
              <th>Qty</th>
              <th>Rate</th>
              <th>Disc. %</th>
              <th>Taxable</th>
              <th>Tax</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {{#each items}}
              <tr>
                <td class="left">
                  <div class="item-name">{{name}}</div>
                  {{#if codeLine}}
                    <div class="item-code">{{codeLine}}</div>
                  {{/if}}
                </td>
                <td>{{quantity}}</td>
                <td>{{unitPrice}}</td>
                <td>{{discountPercent}}%</td>
                <td>{{taxableAmount}}</td>
                <td>{{taxAmount}}</td>
                <td>{{lineTotal}}</td>
              </tr>
            {{/each}}
          </tbody>
        </table>
      </section>

      {{#if hasNotes}}
        <section class="notes">
          <h3>Notes</h3>
          <div class="notes-body">{{{notesHtml}}}</div>
        </section>
      {{/if}}

      <section class="bottom-grid">
        <div class="card">
          <h3>Tax Breakdown</h3>
          <div class="row"><span>CGST ({{taxSummary.cgst.rate}}{{taxSummary.cgst.rateSuffix}})</span><strong>{{taxSummary.cgst.amount}}</strong></div>
          <div class="row"><span>SGST ({{taxSummary.sgst.rate}}{{taxSummary.sgst.rateSuffix}})</span><strong>{{taxSummary.sgst.amount}}</strong></div>
          <div class="row"><span>IGST ({{taxSummary.igst.rate}}{{taxSummary.igst.rateSuffix}})</span><strong>{{taxSummary.igst.amount}}</strong></div>
        </div>
        <div class="card totals">
          {{#if hasInvoiceLevelDiscount}}
            <div class="row"><span>Sum of item values (taxable)</span><strong>{{lineItemsTaxableSum}}</strong></div>
            {{#if showInvoicePercentDiscount}}
              <div class="row less"><span>Less: Discount ({{discountPercent}}%)</span><strong>{{invoiceDiscountPercentAmount}}</strong></div>
            {{/if}}
            {{#if showInvoiceFixedDiscount}}
              <div class="row less"><span>Less: Additional discount</span><strong>{{discountFixedAmount}}</strong></div>
            {{/if}}
          {{/if}}
          <div class="row"><span>Taxable value</span><strong>{{taxableValue}}</strong></div>
          <div class="row"><span>Total tax</span><strong>{{totalTax}}</strong></div>
          {{#if showRoundOff}}
            <div class="row"><span>Round Off</span><strong>{{roundOffAmount}}</strong></div>
          {{/if}}
          <hr />
          <div class="row grand"><span>Total</span><strong>{{totalAmount}}</strong></div>
          <div class="row"><span>Paid</span><strong>{{paidAmount}}</strong></div>
          <div class="row grand due"><span>{{#if isReturnDoc}}Balance to adjust{{else}}Balance Due{{/if}}</span><strong>{{balanceDue}}</strong></div>
        </div>
      </section>

      {{#if showPaymentBankDetails}}
        <section class="payment-bank">
          <h3>{{paymentBankTitle}}</h3>
          {{#each paymentBankLines}}
            <div class="payment-bank-line">{{this}}</div>
          {{/each}}
        </section>
      {{/if}}

      <footer>
        {{#if business.signatureUrl}}
          <div class="signature-row">
            <div class="signature-block">
              <img class="signature-img" src="{{business.signatureUrl}}" alt="" />
              <div class="signatory-line"></div>
              <div class="signatory-label">Authorized Signatory</div>
              <div class="signatory-business">{{business.name}}</div>
            </div>
          </div>
        {{/if}}
        {{#if business.website}}
          <div class="footer-site">{{business.website}}</div>
        {{/if}}
        {{#unless business.signatureUrl}}
          <p class="footer-legal">This is a system-generated invoice and does not require a signature.</p>
        {{/unless}}
      </footer>
    </div>
  </body>
</html>
`;

import { currentYear, escapeHtml } from "./shared.js";

export interface LowStockAlertEmailTemplateInput {
  itemName: string;
  currentStock: string;
  minimumStock: string;
  businessName?: string;
}

export function buildLowStockAlertEmail(input: LowStockAlertEmailTemplateInput): {
  subject: string;
  html: string;
} {
  const context = input.businessName ? ` for ${escapeHtml(input.businessName)}` : "";
  const y = currentYear();
  const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #f8f9fa; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
          .content { background-color: #fff; padding: 30px; border: 1px solid #e9ecef; border-radius: 0 0 8px 8px; }
          .alert-box { background-color: #fff3cd; border: 1px solid #ffc107; padding: 16px; border-radius: 8px; margin: 16px 0; }
          .footer { margin-top: 20px; font-size: 12px; color: #6c757d; border-top: 1px solid #e9ecef; padding-top: 20px; }
          h1 { color: #2c3e50; margin-top: 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Billbook</h1>
          </div>
          <div class="content">
            <p>Hello,</p>
            <p>This is a low stock alert${context}.</p>
            <div class="alert-box">
              <strong>${escapeHtml(input.itemName)}</strong><br>
              Current stock: <strong>${escapeHtml(input.currentStock)}</strong><br>
              Minimum stock: <strong>${escapeHtml(input.minimumStock)}</strong>
            </div>
            <p>Consider restocking this item to avoid running out.</p>
            <div class="footer">
              <p>© ${y} Billbook. This is an automated email. Please do not reply.</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  return { subject: "Billbook – Low stock alert", html };
}

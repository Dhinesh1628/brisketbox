/** The order as the server sends it. The invoice reads many optional fields, so it is typed loosely. */
type Order = Record<string, any>;

/** Everything the invoice needs that does not live on the order. Passed in so this file stays pure. */
export interface InvoiceContext {
  supportEmail: string;
  /** The registered company name and business address, from Vercel env variables; empty hides them. */
  legalName: string;
  address: string;
  /** BrisketBox's own GSTIN and FSSAI licence, from Vercel env variables; empty hides the line. */
  gstin: string;
  fssaiLicense: string;
  pin: string;
  /** The phone app saves a PDF with its own button, so it leaves the page's print button out. */
  printButton?: boolean;
  /** A narrow-screen layout for reading on a phone. Leave it off for the PDF, which is paper-sized. */
  compact?: boolean;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/*
 * Copy of frontend/src/utils/invoiceHtml.ts for the phone app. Keep the two in step.
 */

/**
 * The invoice page. FSSAI rules ask for the seller's licence number on the invoice, so the supplying
 * shop's number (order.partnerFssai, added by the server) and BrisketBox's own are printed whenever
 * they exist. Nothing is printed for a number that is not set, and none is ever made up.
 */
export function buildInvoiceHtml(order: Order, ctx: InvoiceContext): string {
  const orderDate = order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }) : new Date().toLocaleDateString();

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>BrisketBox Tax Invoice #${escapeHtml(order.orderNumber || order.id)}</title>
      ${ctx.compact ? '<meta name="viewport" content="width=device-width, initial-scale=1">' : ''}
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 30px; color: #1e293b; background: #fff; }
        .invoice-box { max-width: 800px; margin: auto; border: 1px solid #e2e8f0; padding: 30px; border-radius: 12px; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #d11243; padding-bottom: 20px; }
        .logo-text { font-size: 26px; font-weight: 900; color: #d11243; letter-spacing: -0.5px; }
        .tagline { font-size: 11px; color: #64748b; margin-top: 2px; }
        .invoice-title { text-align: right; }
        .invoice-title h2 { margin: 0; font-size: 22px; color: #0f172a; text-transform: uppercase; }
        .invoice-title p { margin: 4px 0 0; font-size: 12px; color: #64748b; }
        .parties { display: flex; justify-content: space-between; margin-top: 25px; font-size: 12px; line-height: 1.6; }
        .party { width: 48%; }
        .party h4 { margin: 0 0 6px; font-size: 13px; text-transform: uppercase; color: #475569; }
        table { width: 100%; border-collapse: collapse; margin-top: 25px; font-size: 12px; }
        th { background: #f8fafc; color: #475569; font-weight: 700; text-align: left; padding: 10px 12px; border-bottom: 1px solid #cbd5e1; }
        td { padding: 12px; border-bottom: 1px solid #e2e8f0; }
        .text-right { text-align: right; }
        .text-center { text-align: center; }
        .total-section { margin-top: 20px; display: flex; justify-content: flex-end; }
        .totals-table { width: 340px; font-size: 12px; line-height: 1.8; }
        .totals-table .total-row { font-size: 15px; font-weight: 900; color: #d11243; border-top: 2px solid #e2e8f0; padding-top: 6px; }
        .deposit-highlight { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 12px; margin-top: 25px; font-size: 11px; color: #166534; line-height: 1.5; }
        .footer { margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 15px; font-size: 11px; color: #94a3b8; text-align: center; }
        @media print {
          body { padding: 0; }
          .invoice-box { border: none; padding: 0; }
          .no-print { display: none; }
        }
      ${ctx.compact ? `.invoice-box { padding: 14px; } body { padding: 8px; } .parties { flex-direction: column; gap: 14px; } .party { width: 100%; } .items-wrap { overflow-x: auto; } table { font-size: 11px; min-width: 520px; }` : ''}
      </style>
    </head>
    <body>
      <div class="invoice-box">
        <div class="header">
          <div>
            <div class="logo-text">BrisketBox</div>
            <div class="tagline">Freshness, Sealed with Flavour • Chilled Cold Chain</div>
          </div>
          <div class="invoice-title">
            <h2>Tax Invoice</h2>
            <p><strong>Order #:</strong> ${escapeHtml(order.orderNumber || order.id)}</p>
            <p><strong>Handover PIN:</strong> <span style="font-family: monospace; font-size: 13px; font-weight: 900; color: #d11243; background: #fff1f2; padding: 2px 6px; border-radius: 4px; border: 1px solid #fecdd3;">${escapeHtml(ctx.pin)}</span></p>
            <p><strong>Date:</strong> ${escapeHtml(orderDate)}</p>
            <p><strong>Status:</strong> ${escapeHtml(order.paymentStatus || 'PAID')}</p>
          </div>
        </div>

        <div class="parties">
          <div class="party">
            <h4>Billed By:</h4>
            ${ctx.legalName
              ? `<strong>${escapeHtml(ctx.legalName)}</strong><br>
            Trading as BrisketBox Fresh Meats & Seafood<br>`
              : '<strong>BrisketBox Fresh Meats & Seafood</strong><br>'}
            Cold-Chain Operations & Delivery${ctx.address ? `<br>
            ${escapeHtml(ctx.address)}` : ''}${ctx.supportEmail ? `<br>
            Support: ${escapeHtml(ctx.supportEmail)}` : ''}${ctx.gstin ? `<br>
            GSTIN: ${escapeHtml(ctx.gstin)}` : ''}${ctx.fssaiLicense ? `<br>
            FSSAI licence: ${escapeHtml(ctx.fssaiLicense)}` : ''}${order.partnerName ? `<br><br>
            <strong>Supplying shop:</strong> ${escapeHtml(order.partnerName)}${order.partnerFssai ? `<br>
            Shop FSSAI licence: ${escapeHtml(order.partnerFssai)}` : ''}` : ''}
          </div>
          <div class="party">
            <h4>Billed To:</h4>
            <strong>${escapeHtml(order.customerName || 'Customer')}</strong><br>
            ${order.customerPhone ? `Phone: ${escapeHtml(order.customerPhone)}<br>` : ''}
            ${order.customerEmail ? `Email: ${escapeHtml(order.customerEmail)}<br>` : ''}
            ${escapeHtml(order.deliveryAddress)}
          </div>
        </div>

        <div class="items-wrap"><table>
          <thead>
            <tr>
              <th>#</th>
              <th>Item Description</th>
              <th class="text-center">Cut Style</th>
              <th class="text-center">Qty</th>
              <th class="text-right">Rate</th>
              <th class="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${order.items.map((it: any, idx: number) => `
              <tr>
                <td>${idx + 1}</td>
                <td><strong>${escapeHtml(it.name)}</strong><br><span style="font-size: 11px; color: #64748b;">${escapeHtml(it.unit)} (${escapeHtml(it.netWeight || '450g net')})</span></td>
                <td class="text-center">${escapeHtml(it.cutStyle || 'Standard')}</td>
                <td class="text-center">${escapeHtml(it.quantity)}</td>
                <td class="text-right">₹${escapeHtml(it.price)}</td>
                <td class="text-right">₹${escapeHtml(it.price * it.quantity)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table></div>

        <div class="total-section">
          <div class="totals-table">
            <div style="display: flex; justify-content: space-between;">
              <span>Subtotal:</span>
              <strong>₹${escapeHtml(order.subtotal)}</strong>
            </div>
            ${order.discountAmount ? `
            <div style="display: flex; justify-content: space-between; color: #16a34a;">
              <span>Promo Discount (${escapeHtml(order.couponCode || 'PROMO')}):</span>
              <strong>-₹${escapeHtml(order.discountAmount)}</strong>
            </div>
            ` : ''}
            <div style="display: flex; justify-content: space-between;">
              <span>Delivery Fee:</span>
              <span>${order.shippingFee === 0 ? 'FREE' : `₹${escapeHtml(order.shippingFee)}`}</span>
            </div>
            <div class="total-row" style="display: flex; justify-content: space-between;">
              <span>Total Paid:</span>
              <span>₹${escapeHtml(order.total || order.totalAmount)}</span>
            </div>
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">
              Payment Method: <strong>${escapeHtml(order.paymentMethod || 'Not recorded')}</strong><br>
              ${order.razorpayPaymentId ? `Razorpay Payment ID: <strong>${escapeHtml(order.razorpayPaymentId)}</strong>` : ''}
            </div>
          </div>
        </div>



        <div class="footer">
          This is a computer-generated tax invoice and does not require physical signature. Generated via BrisketBox Cold-Chain Core Engine.
        </div>

        ${ctx.printButton === false ? '' : `<div class="no-print" style="margin-top: 20px; text-align: center;">
          <button onclick="window.print()" style="background: #d11243; color: #fff; border: none; padding: 10px 24px; border-radius: 8px; font-weight: bold; cursor: pointer;">
            Print / Save as PDF
          </button>
        </div>`}
      </div>
    </body>
    </html>
  `;
}

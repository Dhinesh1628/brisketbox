import type { Order } from '../types';
import { getOrderDeliveryPin } from './pinHelper';
import { SUPPORT_EMAIL, GSTIN, FSSAI_LICENSE, LEGAL_NAME, BUSINESS_ADDRESS } from '../config/support';
import { buildInvoiceHtml } from './invoiceHtml';

export function generateAndPrintInvoice(order: Order) {
  const invoiceWindow = window.open('', '_blank', 'width=850,height=900');
  if (!invoiceWindow) {
    alert('Please allow popups to view and download your invoice.');
    return;
  }

  const invoiceHtml = buildInvoiceHtml(order, {
    supportEmail: SUPPORT_EMAIL,
    legalName: LEGAL_NAME,
    address: BUSINESS_ADDRESS,
    gstin: GSTIN,
    fssaiLicense: FSSAI_LICENSE,
    pin: order.deliveryPin || getOrderDeliveryPin(order)
  });

  invoiceWindow.document.write(invoiceHtml);
  invoiceWindow.document.close();
}

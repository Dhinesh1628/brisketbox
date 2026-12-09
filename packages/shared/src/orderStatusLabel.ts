/** Plain-language order status for customers (instead of raw codes like OUT_FOR_DELIVERY). */
const LABELS: Record<string, string> = {
  PENDING: 'Placed', PENDING_PAYMENT: 'Awaiting payment', CONFIRMED: 'Confirmed', PREPARING: 'Being cut',
  QUALITY_CHECK: 'Quality check', PACKED: 'Packed', READY_FOR_PICKUP: 'Packed', RIDER_ASSIGNED: 'Rider assigned',
  PICKED_UP: 'Picked up', OUT_FOR_DELIVERY: 'On the way', ARRIVED: 'At your door', DELIVERED: 'Delivered',
  COOLER_RETURNED: 'Delivered', CANCELLED: 'Cancelled', REFUNDED: 'Refunded', REFUND_REQUIRED: 'Refund in progress',
  RETURNED_TO_HUB: 'Returned to store',
};

export function orderStatusLabel(status?: string | null): string {
  const key = String(status || '').toUpperCase().replace(/\s+/g, '_');
  return LABELS[key] || (status ? String(status).replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase()) : 'Placed');
}

/** Where an order is, using the server's status names. */
export const orderStage = (order: any): string =>
  String(order.lifecycleStatus || order.orderStatus || '').toUpperCase();

/** Orders the rider still has to act on. */
export const isActiveOrder = (order: any): boolean =>
  ['CONFIRMED', 'PREPARING', 'QUALITY_CHECK', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'ARRIVED'].includes(orderStage(order));

export const isCashOrder = (order: any): boolean => /cash|cod/i.test(String(order.paymentMethod || ''));

/** The exact amount the server expects the rider to collect on a cash order. */
export const amountDue = (order: any): number => Math.round(Number(order.totalAmount || order.total || 0));

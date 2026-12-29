/** Orders that hold money, or are still being fulfilled, are records that must stay. */
export function canDeleteOrder(order: { status: string; payment_status: string }) {
  return order.status === 'cancelled' && !['paid', 'refund_pending'].includes(order.payment_status)
}

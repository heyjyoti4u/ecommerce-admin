export const stages = ['pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']

// Why an order cannot move to `next`; an empty string means it can.
export function blockedReason(o: { status: string; payment_method: string; payment_status: string }, next: string) {
  if (next === o.status) return ''
  if (o.status === 'cancelled') return 'order is cancelled'
  if (next === 'cancelled') return ['shipped', 'delivered'].includes(o.status) ? 'already shipped' : ''
  if (next === 'pending_payment') return o.payment_status === 'pending' ? '' : 'payment already recorded'
  return o.payment_method !== 'cod' && o.payment_status !== 'paid' ? 'payment not received' : ''
}
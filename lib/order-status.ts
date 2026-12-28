export const stages = ['pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']
export const allowedNext: Record<string, string[]> = {
  pending_payment: ['confirmed', 'cancelled'], confirmed: ['processing', 'cancelled'], processing: ['shipped', 'cancelled'],
  shipped: ['delivered'], delivered: [], cancelled: [],
}

import 'server-only'

export const refundsConfigured = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)

async function razorpay<T>(path: string, init: RequestInit = {}): Promise<T> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
    ...init, cache: 'no-store', signal: AbortSignal.timeout(10_000),
    headers: { ...init.headers, Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result?.error?.description || 'Razorpay request failed.')
  return result as T
}

type Refund = { id: string; status: string; amount: number }

/** Refunds the whole payment once. Matches the storefront's request and idempotency key. */
export async function ensureFullRefund(paymentId: string, amountPaise: number, order: { id: string; order_number: string }): Promise<Refund> {
  const existing = await razorpay<{ items?: Refund[] }>(`payments/${paymentId}/refunds`)
  const all = existing.items ?? []
  const live = all.filter((refund) => refund.status !== 'failed')
  const refunded = live.reduce((sum, refund) => sum + Number(refund.amount), 0)
  if (live.length && refunded >= amountPaise) return live.find((refund) => refund.status === 'pending') ?? live[0]
  return razorpay<Refund>(`payments/${paymentId}/refund`, {
    method: 'POST',
    headers: { 'X-Refund-Idempotency': `refund-${paymentId}-${refunded}-${all.length - live.length}` },
    body: JSON.stringify({ amount: amountPaise - refunded, notes: { order_id: order.id, order_number: order.order_number } }),
  })
}

/** Whether money is captured or held against a Razorpay order. Unknown without keys. */
export async function hasLivePayment(razorpayOrderId: string | null | undefined) {
  if (!razorpayOrderId || !refundsConfigured()) return false
  const result = await razorpay<{ items?: Array<{ status: string }> }>(`orders/${razorpayOrderId}/payments`)
  return (result.items ?? []).some((payment) => ['captured', 'authorized'].includes(payment.status))
}

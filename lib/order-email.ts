import { getAdminSupabase } from '@/lib/supabase/admin'

const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

/** Tells the customer their parcel has left. Off until RESEND_API_KEY and ORDER_EMAIL_FROM are set. */
export async function sendShippedEmail(orderId: string) {
  const key = process.env.RESEND_API_KEY, from = process.env.ORDER_EMAIL_FROM
  if (!key || !from) return
  try {
    const { data: order } = await getAdminSupabase().from('orders')
      .select('order_number,tracking_number,courier_partner,customer_profiles(email,full_name)').eq('id', orderId).maybeSingle()
    const customer = order?.customer_profiles as unknown as { email?: string; full_name?: string } | null
    if (!order || !customer?.email) return
    const store = (process.env.NEXT_PUBLIC_STORE_URL || 'https://ecommerce-store-development.jyotimohanty289.workers.dev').replace(/\/$/, '')
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'idempotency-key': `order-shipped-${orderId}` },
      body: JSON.stringify({
        from, to: [customer.email], subject: `Your ORO order ${order.order_number} has shipped`,
        html: `<h2>Your order is on the way.</h2><p>Hello ${escape(customer.full_name || 'there')}, order <b>${escape(order.order_number)}</b> has shipped.</p><p>Courier: ${escape(order.courier_partner || 'Our delivery partner')}<br>Tracking ID: <b>${escape(order.tracking_number)}</b></p><p><a href="${store}/account">View your order</a></p>`,
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) console.error('[admin/email] Resend answered', response.status)
  } catch (cause) { console.error('[admin/email] Could not send:', cause) }
}

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'
import { canDeleteOrder } from '@/lib/order-delete'
import { hasLivePayment } from '@/lib/razorpay'

type Context = { params: Promise<{ id: string }> }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const caught = (e: unknown) => {
  const message = e instanceof Error ? e.message : 'Request failed'
  return fail(message, message === 'UNAUTHORIZED' ? 401 : 400)
}

async function manager(params: Context['params']) {
  const admin = await requireAdmin()
  if (admin.role !== 'owner' && admin.role !== 'admin') return { error: fail('Only an owner or admin can change customers.', 403) }
  const { id } = await params
  if (!uuid.test(id)) return { error: fail('Invalid customer.', 400) }
  return { id }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id, error } = await manager(params)
    if (error) return error
    const body = await request.json()
    const text = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max)
    const patch = {
      full_name: text(body.full_name, 240), phone: text(body.phone, 20).replace(/\D/g, '').slice(-10),
      address: text(body.address, 481), city: text(body.city, 240), state: text(body.state, 240), postal_code: text(body.postal_code, 6),
    }
    if (patch.full_name.length < 2) return fail('Enter the customer’s name.', 400)
    if (patch.phone && !/^[6-9]\d{9}$/.test(patch.phone)) return fail('Enter a valid 10-digit mobile number.', 400)
    if (patch.postal_code && !/^\d{6}$/.test(patch.postal_code)) return fail('PIN code must be 6 digits.', 400)
    const { data, error: updateError } = await getAdminSupabase().from('customer_profiles').update(patch).eq('id', id)
      .select('id,full_name,phone,address,city,state,postal_code').maybeSingle()
    if (updateError) return fail('Could not save the customer.', 500)
    if (!data) return fail('Customer not found.', 404)
    return NextResponse.json({ ok: true, customer: data })
  } catch (e) { return caught(e) }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id, error } = await manager(params)
    if (error) return error
    const db = getAdminSupabase()
    const { data: customer, error: lookup } = await db.from('customer_profiles')
      .select('id,user_id,orders(id,status,payment_status,razorpay_order_id)').eq('id', id).maybeSingle()
    if (lookup) return fail('Could not load the customer.', 500)
    if (!customer) return fail('Customer not found.', 404)
    if (customer.user_id) {
      const { data: staff } = await db.from('admin_users').select('user_id').eq('user_id', customer.user_id).maybeSingle()
      if (staff) return fail('This is a staff account. Remove it from Staff access first.', 409)
    }
    const orders = customer.orders ?? []
    if (!orders.every(canDeleteOrder)) return fail('This customer has orders that are active or paid. Cancel them first (paid ones are refunded), then delete.', 409)
    for (const order of orders) {
      if (await hasLivePayment(order.razorpay_order_id)) return fail('Razorpay shows money on one of these orders. Refund it before deleting.', 409)
    }
    if (orders.length) {
      const { error: orderError } = await db.from('orders').delete().in('id', orders.map((o) => o.id)).eq('status', 'cancelled')
      if (orderError) return fail('Could not delete this customer’s orders.', 500)
    }
    // An order placed meanwhile still points at the profile, so the database refuses this.
    const { error: deleteError } = await db.from('customer_profiles').delete().eq('id', id)
    if (deleteError) return fail('Could not delete the customer. Refresh and try again.', 409)
    return NextResponse.json({ ok: true })
  } catch (e) { return caught(e) }
}

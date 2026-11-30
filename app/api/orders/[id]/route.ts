import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'
const valid=['pending_payment','confirmed','processing','shipped','delivered','cancelled']
const allowed:Record<string,string[]>={pending_payment:['confirmed','cancelled'],confirmed:['processing','cancelled'],processing:['shipped','cancelled'],shipped:['delivered'],delivered:[],cancelled:[]}
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}) {
  try {
    const admin = await requireAdmin()
    const { id } = await params
    const body = await request.json()
    const db = getAdminSupabase()

    if (!valid.includes(body.status)) return NextResponse.json({ error: 'Invalid order status' }, { status: 400 })

    // Keep this lookup independent of optional fulfilment timestamp columns so
    // older databases still return the real order instead of a misleading 404.
    const { data: current, error: lookupError } = await db
      .from('orders')
      .select('id,status,payment_status,payment_method')
      .eq('id', id)
      .maybeSingle()

    if (lookupError) {
      console.error('[admin/orders] Order lookup failed:', lookupError.message)
      return NextResponse.json({ error: 'Could not load this order. Check the orders table schema and admin database connection.' }, { status: 500 })
    }
    if (!current) return NextResponse.json({ error: 'Order not found. Refresh the orders list and try again.' }, { status: 404 })

    if (current.status !== body.status && !allowed[current.status]?.includes(body.status)) {
      return NextResponse.json({ error: `Cannot change ${current.status} to ${body.status}` }, { status: 409 })
    }
    if (body.status === 'confirmed' && current.payment_method === 'upi' && current.payment_status !== 'paid') {
      return NextResponse.json({ error: 'Online order cannot be accepted until payment is confirmed.' }, { status: 409 })
    }

    const patch: Record<string, string> = { status: body.status }
    if (body.courier_partner !== undefined) patch.courier_partner = String(body.courier_partner).slice(0, 120)
    if (body.tracking_number !== undefined) patch.tracking_number = String(body.tracking_number).slice(0, 160)
    if (body.status === 'shipped' && !patch.tracking_number?.trim()) {
      return NextResponse.json({ error: 'Add tracking ID before marking shipped.' }, { status: 400 })
    }

    const { data: order, error: updateError } = await db
      .from('orders')
      .update(patch)
      .eq('id', id)
      .select('id,order_number,status,payment_status,payment_method,total,tracking_number,courier_partner,created_at')
      .single()

    if (updateError) {
      console.error('[admin/orders] Order update failed:', updateError.message)
      return NextResponse.json({ error: 'Order update failed. Please check the orders table permissions and columns.' }, { status: 500 })
    }
    return NextResponse.json({ ok: true, order, updatedBy: admin.id })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Could not update order'
    return NextResponse.json({ error: message }, { status: message === 'UNAUTHORIZED' ? 401 : 400 })
  }
}

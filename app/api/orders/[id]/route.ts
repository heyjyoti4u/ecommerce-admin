import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'
import { allowedNext as allowed, stages as valid } from '@/lib/order-status'
import { canDeleteOrder } from '@/lib/order-delete'
import { ensureFullRefund, hasLivePayment, refundsConfigured } from '@/lib/razorpay'
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}) {
  try {
    const admin = await requireAdmin()
    const { id } = await params
    const body = await request.json()
    const db = getAdminSupabase()

    const whatsappStatus = body.cod_whatsapp_status
    if (body.status !== undefined && !valid.includes(body.status)) return NextResponse.json({ error: 'Invalid order status' }, { status: 400 })
    if (whatsappStatus !== undefined && !['pending','confirmed'].includes(whatsappStatus)) return NextResponse.json({ error: 'Invalid WhatsApp confirmation status' }, { status: 400 })
    if (body.status === undefined && whatsappStatus === undefined && body.courier_partner === undefined && body.tracking_number === undefined) return NextResponse.json({ error: 'No order changes supplied' }, { status: 400 })

    // Keep this lookup independent of optional fulfilment timestamp columns so
    // older databases still return the real order instead of a misleading 404.
    const { data: current, error: lookupError } = await db
      .from('orders')
      .select('id,order_number,total,status,payment_status,payment_method,cod_whatsapp_status,razorpay_payment_id')
      .eq('id', id)
      .maybeSingle()

    if (lookupError) {
      console.error('[admin/orders] Order lookup failed:', lookupError.message)
      return NextResponse.json({ error: 'Could not load this order. Check the orders table schema and admin database connection.' }, { status: 500 })
    }
    if (!current) return NextResponse.json({ error: 'Order not found. Refresh the orders list and try again.' }, { status: 404 })

    if (body.status !== undefined && current.status !== body.status && !allowed[current.status]?.includes(body.status)) {
      return NextResponse.json({ error: `Cannot change ${current.status} to ${body.status}` }, { status: 409 })
    }
    if (body.status === 'confirmed' && current.payment_method === 'upi' && current.payment_status !== 'paid') {
      return NextResponse.json({ error: 'Online order cannot be accepted until payment is confirmed.' }, { status: 409 })
    }

    const patch: Record<string, string> = {}
    if (body.status !== undefined) patch.status = body.status
    const changing = body.status !== undefined && body.status !== current.status
    if (whatsappStatus !== undefined) {
      if (whatsappStatus === 'confirmed' && ['cancelled', 'pending_payment'].includes(current.status)) {
        return NextResponse.json({ error: 'A cancelled or unpaid order cannot be approved.' }, { status: 409 })
      }
      patch.cod_whatsapp_status = whatsappStatus
    }
    if (body.courier_partner !== undefined) patch.courier_partner = String(body.courier_partner).slice(0, 120)
    if (body.tracking_number !== undefined) patch.tracking_number = String(body.tracking_number).slice(0, 160)
    if (body.status === 'shipped' && !patch.tracking_number?.trim()) {
      return NextResponse.json({ error: 'Add tracking ID before marking shipped.' }, { status: 400 })
    }

    if (changing && body.status === 'delivered' && current.payment_method === 'cod' && current.payment_status === 'pending') {
      patch.payment_status = 'paid' // cash was collected at the door
    }
    if (changing && body.status === 'cancelled') {
      patch.cancelled_at = new Date().toISOString()
      patch.cancellation_reason = 'Cancelled by the store'
      const owesRefund = ['paid', 'refund_pending'].includes(current.payment_status) && current.payment_method !== 'cod'
      if (owesRefund) {
        if (admin.role !== 'owner' && admin.role !== 'admin') return NextResponse.json({ error: 'Only an owner or admin can cancel a paid order.' }, { status: 403 })
        if (!current.razorpay_payment_id || !refundsConfigured()) {
          return NextResponse.json({ error: 'This order is paid and cannot be refunded from here. Add the Razorpay keys to the admin app first.' }, { status: 409 })
        }
        const refund = await ensureFullRefund(current.razorpay_payment_id, Math.round(Number(current.total) * 100), current)
        if (!['processed', 'pending'].includes(refund.status)) return NextResponse.json({ error: 'Razorpay has not confirmed the refund. The order was not cancelled.' }, { status: 502 })
        patch.payment_status = refund.status === 'processed' ? 'refunded' : 'refund_pending'
        patch.refund_id = refund.id
      } else if (current.payment_method === 'upi' && current.payment_status === 'pending') {
        patch.payment_status = 'failed'
      }
    }

    // Only write if nobody changed the order meanwhile, so a cancelled order is never revived.
    const { data: order, error: updateError } = await db
      .from('orders')
      .update(patch)
      .eq('id', id)
      .eq('status', current.status)
      .eq('payment_status', current.payment_status)
      .select('id,order_number,status,payment_status,payment_method,cod_whatsapp_status,total,tracking_number,courier_partner,created_at')
      .maybeSingle()

    if (updateError) {
      console.error('[admin/orders] Order update failed:', updateError.message)
      return NextResponse.json({ error: 'Order update failed. Please check the orders table permissions and columns.' }, { status: 500 })
    }
    if (!order) return NextResponse.json({ error: 'This order changed while you were editing it. Refresh and try again.' }, { status: 409 })
    return NextResponse.json({ ok: true, order, updatedBy: admin.id })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Could not update order'
    return NextResponse.json({ error: message }, { status: message === 'UNAUTHORIZED' ? 401 : 400 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin()
    if (admin.role !== 'owner' && admin.role !== 'admin') return NextResponse.json({ error: 'Only an owner or admin can delete orders.' }, { status: 403 })
    const { id } = await params
    const db = getAdminSupabase()
    const { data: order, error } = await db.from('orders').select('id,status,payment_status,razorpay_order_id').eq('id', id).maybeSingle()
    if (error) return NextResponse.json({ error: 'Could not load this order.' }, { status: 500 })
    if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
    if (!canDeleteOrder(order)) return NextResponse.json({ error: 'Cancel the order first. Paid orders are refunded when cancelled.' }, { status: 409 })
    if (await hasLivePayment(order.razorpay_order_id)) return NextResponse.json({ error: 'Razorpay shows money on this order. Refund it before deleting.' }, { status: 409 })
    const { error: deleteError } = await db.from('orders').delete().eq('id', id).eq('status', 'cancelled').eq('payment_status', order.payment_status)
    if (deleteError) return NextResponse.json({ error: 'Could not delete this order.' }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Could not delete the order'
    return NextResponse.json({ error: message }, { status: message === 'UNAUTHORIZED' ? 401 : 400 })
  }
}

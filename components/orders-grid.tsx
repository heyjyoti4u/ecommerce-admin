'use client'
import { useRouter } from 'next/navigation'

import { useEffect, useMemo, useState } from 'react'
import { Search, Save, MessageCircle, Package, Truck, UserRound, CalendarDays, ChevronDown } from 'lucide-react'
import { confirmAction } from '@/lib/confirm'
import CustomerEditor, { type CustomerDetails } from '@/components/customer-editor'
import { canDeleteOrder } from '@/lib/order-delete'
import { formatINR } from '@/lib/format'
import { blockedReason, stages } from '@/lib/order-status'

const labels: Record<string, string> = { pending_payment: 'Payment pending', confirmed: 'Accepted', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' }

const tabs = [['unapproved', 'Unapproved'], ['approved', 'Approved'], ['cancelled', 'Cancelled']] as const
// Approval is stored in cod_whatsapp_status, and applies to online orders as well.
const tabOf = (o: any) => o.status === 'cancelled' ? 'cancelled' : o.cod_whatsapp_status === 'confirmed' ? 'approved' : 'unapproved'

export default function OrdersGrid({ initialOrders, canManage }: { initialOrders: any[]; canManage: boolean }) {
  const router = useRouter()
  const [rows, setRows] = useState(initialOrders)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('unapproved')
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const list = useMemo(() => rows.filter(o => tabOf(o) === tab && (filter === 'all' || o.status === filter) && [o.order_number, o.customer_profiles?.full_name, o.customer_profiles?.phone, o.customer_profiles?.email].join(' ').toLowerCase().includes(q.toLowerCase())), [rows, filter, q, tab])

  async function save(id: string, patch: any) {
    setBusy(id); setNote('')
    try {
      const r = await fetch('/api/orders/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'Save failed')
      setRows(old => old.map(o => o.id === id ? { ...o, ...d.order } : o))
      setNote('Order updated successfully.'); router.refresh()
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not save order.') }
    finally { setBusy('') }
  }

  async function remove(o: any) {
    if (!await confirmAction({ title: `Delete ${o.order_number}?`, text: 'The order and its history will be removed for good.', confirmLabel: 'Delete order', cancelLabel: 'Keep order' })) return
    setBusy(o.id); setNote('')
    try {
      const r = await fetch('/api/orders/' + o.id, { method: 'DELETE' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'Delete failed')
      setRows(old => old.filter(row => row.id !== o.id))
      setNote('Order deleted.'); router.refresh()
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not delete the order.') }
    finally { setBusy('') }
  }
  const customerSaved = (saved: CustomerDetails) => { setRows(old => old.map(o => o.customer_id === saved.id ? { ...o, customer_profiles: { ...o.customer_profiles, ...saved } } : o)); router.refresh() }

  return <section className="orders-panel">
    <div className="orders-tabs" role="tablist">{tabs.map(([key, label]) => <button type="button" role="tab" key={key} aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => { setTab(key); setFilter('all') }}>{label} <span>{rows.filter(o => tabOf(o) === key).length}</span></button>)}</div>
    <div className="orders-toolbar">
      <label className="orders-search"><Search size={17} /><input placeholder="Search by order, customer or phone" value={q} onChange={e => setQ(e.target.value)} /></label>
      <select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{stages.map(s => <option key={s} value={s}>{labels[s]}</option>)}</select>
      <span className="orders-count">{list.length} {list.length === 1 ? 'order' : 'orders'}</span>
    </div>
    {note && <p className="notice orders-notice">{note}</p>}
    <div className="orders-list">
      {list.map(o => <OrderCard key={o.id} order={o} busy={busy === o.id} save={save} remove={canManage ? remove : undefined} onCustomerSaved={canManage ? customerSaved : undefined} />)}
      {!list.length && <div className="orders-empty"><Package size={25}/><strong>No orders found</strong><span>Try another tab, search or status filter.</span></div>}
    </div>
  </section>
}

function OrderCard({ order: o, busy, save, remove, onCustomerSaved }: { order: any; busy: boolean; save: (id: string, patch: any) => void; remove?: (order: any) => void; onCustomerSaved?: (saved: CustomerDetails) => void }) {
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState(o.status)
  const [courier, setCourier] = useState(o.courier_partner ?? '')
  const [tracking, setTracking] = useState(o.tracking_number ?? '')
  const [open, setOpen] = useState(false)
  const [template, setTemplate] = useState<'confirmation' | 'tracking' | 'custom'>('confirmation')
  const [draft, setDraft] = useState<string | null>(null)
  useEffect(() => setStatus(o.status), [o.status])
  const phone = String(o.customer_profiles?.phone ?? '').replace(/\D/g, '')
  const customerName = o.customer_profiles?.full_name ?? 'Customer'
  const orderNumber = o.order_number
  const whatsappUrl = (message: string) => 'https://wa.me/' + (phone.length === 10 ? '91' + phone : phone) + '?text=' + encodeURIComponent(message)
  const lines = (o.order_items ?? []).map((i: any) => `• ${i.product_name} (${[i.color, i.size, 'Qty ' + i.quantity].filter(Boolean).join(', ')})`).join('\n')
  const p = o.customer_profiles
  const address = [p?.address, p?.city, p?.state, p?.postal_code].filter(Boolean).join(', ') || 'Please share your full delivery address'
  const total = formatINR(Number(o.total))
  const payment = o.payment_status === 'paid' ? `${total} (paid)` : o.payment_method === 'cod' ? `${total} (Cash on Delivery)` : `${total} (payment pending)`
  const accountUrl = (process.env.NEXT_PUBLIC_STORE_URL || 'https://ecommerce-store-development.jyotimohanty289.workers.dev').replace(/\/$/, '') + '/account'
  const details = `*Order ID:* ${orderNumber}\n\n*Items:*\n${lines}\n\n*Total:* ${payment}\n*Delivery address:* ${address}\n\n*Track your order:* ${accountUrl}`
  const confirmation = o.cod_whatsapp_status === 'confirmed'
    ? `Hello ${customerName},\n\nGreat news! Your *ORO* order is confirmed. ✅\n\n${details}\n\nWe will share the tracking details once it is shipped. Thank you for shopping with ORO!`
    : `Hello ${customerName},\n\nThank you for choosing *ORO*! We have received your order.\n\n${details}\n\n*Important:* Please check your items, size and address. To confirm, reply:\n*Yes, I confirm my order*\n\nTeam ORO`
  const trackingUpdate = `Hello ${customerName},\n\nYour *ORO* order is on the way! 🚚\n\n${details}\n\n*Courier:* ${courier || 'Our delivery partner'}\n*Tracking ID:* ${tracking || 'Will be shared shortly'}\n\nPlease keep your phone reachable for the delivery partner.\n\nTeam ORO`
  const message = draft ?? (template === 'confirmation' ? confirmation : template === 'tracking' ? trackingUpdate : '')
  const pick = (next: typeof template) => { setTemplate(next); setDraft(null) }
  const items = o.order_items ?? []
  const approved = o.cod_whatsapp_status === 'confirmed'
  // A COD order still marked payment pending is accepted as it is approved.
  const accept = o.status === 'pending_payment' && o.payment_method === 'cod'
const approvable = o.status !== 'cancelled'
  const approve = () => { if (approvable && !approved && !busy) save(o.id, { cod_whatsapp_status: 'confirmed', courier_partner: courier, tracking_number: tracking, ...(accept ? { status: 'confirmed' } : {}) }) }

  return <article className="order-card">
    <button type="button" className="order-row" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="order-row-main"><strong>{customerName}</strong><small>{orderNumber} · {items.length} {items.length === 1 ? 'item' : 'items'}</small><small><CalendarDays size={12}/> {new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small></span>
      <span className="order-row-side"><strong>{formatINR(Number(o.total))}</strong><span className="pill">{labels[o.status] ?? o.status}</span><small>{String(o.payment_method).toUpperCase()} · {o.payment_status}</small></span>
      <ChevronDown className="order-chevron" size={18}/>
    </button>
    {open &&     <div className="order-card-body">
      <section className="order-info-block">
        <h3><UserRound size={15}/> Customer</h3>
        <strong>{customerName}</strong>
        <span>{o.customer_profiles?.phone || 'Phone not provided'}</span>
        <span>{o.customer_profiles?.email || 'Email not provided'}</span>
        {(o.customer_profiles?.address || o.customer_profiles?.city) && <p>{[o.customer_profiles?.address, o.customer_profiles?.city, o.customer_profiles?.state, o.customer_profiles?.postal_code].filter(Boolean).join(', ')}</p>}
        {(onCustomerSaved || (remove && canDeleteOrder(o))) && <div className="order-manage">
          {onCustomerSaved && <button type="button" className="secondary-button" onClick={() => setEditing(true)}>Edit details</button>}
          {remove && canDeleteOrder(o) && <button type="button" className="danger-button" disabled={busy} onClick={() => remove(o)}>Delete order</button>}
        </div>}
        {editing && onCustomerSaved && <CustomerEditor customer={{ id: o.customer_id, full_name: o.customer_profiles?.full_name ?? '', phone: o.customer_profiles?.phone ?? '', address: o.customer_profiles?.address ?? '', city: o.customer_profiles?.city ?? '', state: o.customer_profiles?.state ?? '', postal_code: o.customer_profiles?.postal_code ?? '' }} onSaved={onCustomerSaved} onClose={() => setEditing(false)} />}
      </section>
      <section className="order-info-block order-items-block">
        <h3><Package size={15}/> Items ({items.length})</h3>
        {items.map((i: any, n: number) => <div className="order-item" key={n}><span>{i.product_name}<small>{[i.color, i.size].filter(Boolean).join(' / ')} · Qty {i.quantity}</small></span><strong>{formatINR(Number(i.line_total ?? Number(i.unit_price) * Number(i.quantity)))}</strong></div>)}
      </section>
      <section className="order-info-block order-fulfilment">
        <h3><Truck size={15}/> Fulfilment</h3>
        <label>Status<select value={status} onChange={e => setStatus(e.target.value)}>{stages.map(s => { const why = blockedReason(o, s); return <option key={s} value={s} disabled={!!why}>{labels[s]}{why ? ` (${why})` : ''}</option> })}</select></label>
        <label>Courier partner<input placeholder="e.g. Delhivery" value={courier} onChange={e => setCourier(e.target.value)} /></label>
        <label>Tracking number<input placeholder="Enter tracking ID" value={tracking} onChange={e => setTracking(e.target.value)} /></label>
        <button className="primary-button order-save" disabled={busy} onClick={async () => {
          const refunds = status === 'cancelled' && status !== o.status && o.payment_method !== 'cod' && o.payment_status === 'paid'
          if (status === 'cancelled' && status !== o.status && !await confirmAction({ title: `Cancel ${o.order_number}?`, text: refunds ? `${formatINR(Number(o.total))} will be refunded to the customer.` : 'This cannot be undone.', confirmLabel: refunds ? 'Cancel and refund' : 'Cancel order', cancelLabel: 'Keep order' })) return
          save(o.id, { status, courier_partner: courier, tracking_number: tracking })
        }}><Save size={15}/>{busy ? 'Saving…' : 'Save changes'}</button>
      </section>
      <section className="order-info-block order-whatsapp">
        <h3><MessageCircle size={15}/> Customer messages</h3>
        {phone.length >= 10 ? <>
          <div className="whatsapp-links">{([['confirmation', 'Order confirmation'], ['tracking', 'Tracking update'], ['custom', 'Write my own']] as const).map(([key, label]) => <button type="button" key={key} aria-pressed={template === key} onClick={() => pick(key)}>{label}</button>)}</div>
          <label>Message<textarea rows={12} placeholder="Write a message for the customer…" value={message} onChange={e => setDraft(e.target.value)} /></label>
          {approvable && !approved && <a className="whatsapp-primary" href={whatsappUrl(message)} target="_blank" rel="noreferrer" onClick={approve}><MessageCircle size={15}/> Open WhatsApp and approve</a>}
          <a className="secondary-button" href={whatsappUrl(message)} target="_blank" rel="noreferrer">Open WhatsApp only</a>
          <small>WhatsApp opens with a draft. Send it from the business number 8144850416.</small>
        </> : <span className="cell-sub">Customer phone number is unavailable.</span>}
                {approvable ? <div className="cod-confirm-row"><span className={approved ? 'cod-state confirmed' : 'cod-state'}>{approved ? 'Approved' : 'Not approved'}</span><button className="secondary-button" type="button" disabled={busy} onClick={() => approved ? save(o.id, { cod_whatsapp_status: 'pending' }) : approve()}>{approved ? 'Undo' : 'Move to Approved'}</button></div> : null}
      </section>
    </div>}
  </article>
}
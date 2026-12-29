'use client'

import { useMemo, useState } from 'react'
import { Search, Save, MessageCircle, Package, Truck, UserRound, CalendarDays, IndianRupee } from 'lucide-react'
import { confirmAction } from '@/lib/confirm'
import CustomerEditor, { type CustomerDetails } from '@/components/customer-editor'
import { canDeleteOrder } from '@/lib/order-delete'
import { formatINR } from '@/lib/format'
import { allowedNext, stages } from '@/lib/order-status'

const labels: Record<string, string> = { pending_payment: 'Payment pending', confirmed: 'Accepted', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' }

const tabs = [['unapproved', 'Unapproved'], ['approved', 'Approved'], ['cancelled', 'Cancelled']] as const
// Approval is stored in cod_whatsapp_status, and applies to online orders as well.
const tabOf = (o: any) => o.status === 'cancelled' ? 'cancelled' : o.cod_whatsapp_status === 'confirmed' ? 'approved' : 'unapproved'

export default function OrdersGrid({ initialOrders, canManage }: { initialOrders: any[]; canManage: boolean }) {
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
      setNote('Order updated successfully.')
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
      setNote('Order deleted.')
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not delete the order.') }
    finally { setBusy('') }
  }
  const customerSaved = (saved: CustomerDetails) => setRows(old => old.map(o => o.customer_id === saved.id ? { ...o, customer_profiles: { ...o.customer_profiles, ...saved } } : o))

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
  const [customMessage, setCustomMessage] = useState('')
  const phone = String(o.customer_profiles?.phone ?? '').replace(/\D/g, '')
  const customerName = o.customer_profiles?.full_name ?? 'Customer'
  const orderNumber = o.order_number
  const whatsappUrl = (message: string) => 'https://wa.me/' + (phone.length === 10 ? '91' + phone : phone) + '?text=' + encodeURIComponent(message)
  const confirmation = 'Hello ' + customerName + ', your ORO order ' + orderNumber + ' has been confirmed. Thank you for shopping with us.'
  const trackingUpdate = 'Hello ' + customerName + ', your ORO order ' + orderNumber + ' has been shipped via ' + (courier || 'our delivery partner') + '. Tracking ID: ' + (tracking || 'will be shared shortly') + '.'
  const custom = customMessage.trim()
  const items = o.order_items ?? []
  const approved = o.cod_whatsapp_status === 'confirmed'
  const approvable = !['cancelled', 'pending_payment'].includes(o.status)
  // Sending the confirmation or tracking update approves the order. Courier and
  // tracking are saved too, so they survive the card moving to the other tab.
  const approve = () => { if (approvable && !approved && !busy) save(o.id, { cod_whatsapp_status: 'confirmed', courier_partner: courier, tracking_number: tracking }) }

  return <article className="order-card">
    <div className="order-card-head">
      <div><span className="order-kicker">ORDER</span><h2>{orderNumber}</h2><span className="order-date"><CalendarDays size={13}/>{new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
      <div className="order-total"><span>ORDER TOTAL</span><strong>{formatINR(Number(o.total))}</strong><span className="pill">{String(o.payment_method).toUpperCase()} · {o.payment_status}</span></div>
    </div>
    <div className="order-card-body">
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
        <label>Status<select value={status} onChange={e => setStatus(e.target.value)}>{stages.filter(s => s === o.status || allowedNext[o.status]?.includes(s)).map(s => <option key={s} value={s}>{labels[s]}</option>)}</select></label>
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
          <div className="whatsapp-links"><a href={whatsappUrl(confirmation)} target="_blank" rel="noreferrer" onClick={approve}>Order confirmation</a><a href={whatsappUrl(trackingUpdate)} target="_blank" rel="noreferrer" onClick={approve}>Tracking update</a></div>
          <label>Custom message<textarea rows={3} placeholder="Write a message for the customer…" value={customMessage} onChange={e => setCustomMessage(e.target.value)} /></label>
          <a className="whatsapp-primary" href={whatsappUrl(custom || confirmation)} target="_blank" rel="noreferrer" onClick={custom ? undefined : approve}><MessageCircle size={15}/> Open WhatsApp</a>
          <small>WhatsApp opens with a draft. Send it manually from the business number 8144850416.</small>
        </> : <span className="cell-sub">Customer phone number is unavailable.</span>}
        {approvable && <div className="cod-confirm-row"><span className={approved ? 'cod-state confirmed' : 'cod-state'}>{approved ? 'Approved' : 'Not approved'}</span><button className="secondary-button" type="button" disabled={busy} onClick={() => approved ? save(o.id, { cod_whatsapp_status: 'pending' }) : approve()}>{approved ? 'Undo' : 'Customer messaged · Approve'}</button></div>}
      </section>
    </div>
  </article>
}

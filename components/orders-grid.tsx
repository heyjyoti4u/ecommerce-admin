'use client'

import { useMemo, useState } from 'react'
import { Search, Save } from 'lucide-react'
import { formatINR } from '@/lib/format'

const stages = ['pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']
const labels: Record<string, string> = { pending_payment: 'Payment pending', confirmed: 'Accepted', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' }

export default function OrdersGrid({ initialOrders }: { initialOrders: any[] }) {
  const [rows, setRows] = useState(initialOrders)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const list = useMemo(() => rows.filter(o => (filter === 'all' || o.status === filter) && [o.order_number, o.customer_profiles?.full_name, o.customer_profiles?.phone, o.customer_profiles?.email].join(' ').toLowerCase().includes(q.toLowerCase())), [rows, filter, q])

  async function save(id: string, patch: any) {
    setBusy(id); setNote('')
    try {
      const r = await fetch('/api/orders/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'Save failed')
      setRows(old => old.map(o => o.id === id ? { ...o, ...d.order } : o))
      setNote('Order updated.')
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not save order.') }
    finally { setBusy('') }
  }

  return <section className="panel">
    <div className="toolbar">
      <label className="search-field"><Search size={16} /><input placeholder="Search order, customer, phone…" value={q} onChange={e => setQ(e.target.value)} /></label>
      <select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{stages.map(s => <option key={s} value={s}>{labels[s]}</option>)}</select>
      <span className="muted">{list.length} orders</span>
    </div>
    {note && <p className="notice">{note}</p>}
    <div className="table-scroll"><table className="sheet">
      <thead><tr><th>Order / Date</th><th>Customer</th><th>WhatsApp</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Courier</th><th>Tracking</th><th>Save</th></tr></thead>
      <tbody>{list.map(o => <OrderRow key={o.id} order={o} busy={busy === o.id} save={save} />)}{!list.length && <tr><td colSpan={10} className="empty">No orders found.</td></tr>}</tbody>
    </table></div>
  </section>
}

function OrderRow({ order: o, busy, save }: { order: any; busy: boolean; save: (id: string, patch: any) => void }) {
  const [status, setStatus] = useState(o.status)
  const [courier, setCourier] = useState(o.courier_partner ?? '')
  const [tracking, setTracking] = useState(o.tracking_number ?? '')
  const [customMessage, setCustomMessage] = useState('')
  const phone = String(o.customer_profiles?.phone ?? '').replace(/\\D/g, '')
  const customerName = o.customer_profiles?.full_name ?? 'Customer'
  const orderNumber = o.order_number
  const whatsappUrl = (message: string) => 'https://wa.me/' + (phone.length === 10 ? '91' + phone : phone) + '?text=' + encodeURIComponent(message)
  const confirmation = 'Hello ' + customerName + ', your ORO order ' + orderNumber + ' has been confirmed. Thank you for shopping with us.'
  const trackingUpdate = 'Hello ' + customerName + ', your ORO order ' + orderNumber + ' has been shipped via ' + (courier || 'our delivery partner') + '. Tracking ID: ' + (tracking || 'will be shared shortly') + '.'
  const custom = customMessage.trim()

  return <tr>
    <td><b>{orderNumber}</b><small className="cell-sub">{new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small></td>
    <td><b>{customerName}</b><small className="cell-sub">{o.customer_profiles?.phone}</small><small className="cell-sub">{o.customer_profiles?.email}</small></td>
    <td><div className="whatsapp-order-actions">
      {phone.length >= 10 ? <>
        <a href={whatsappUrl(confirmation)} target="_blank" rel="noreferrer">Order confirmation</a>
        <a href={whatsappUrl(trackingUpdate)} target="_blank" rel="noreferrer">Tracking update</a>
        <textarea className="cell-input" rows={3} placeholder="Write a custom WhatsApp message…" value={customMessage} onChange={e => setCustomMessage(e.target.value)} />
        <a href={whatsappUrl(custom || confirmation)} target="_blank" rel="noreferrer">Open WhatsApp message</a>
      </> : <span className="cell-sub">Customer phone unavailable</span>}
      {o.payment_method === 'cod' && <><span className="pill">{o.cod_whatsapp_status === 'confirmed' ? 'Customer confirmed' : 'Awaiting confirmation'}</span>{o.cod_whatsapp_status !== 'confirmed' && <button className="save-cell" type="button" disabled={busy} onClick={() => save(o.id, { cod_whatsapp_status: 'confirmed' })}>Mark confirmed</button>}</>}
      <small className="cell-sub">Open WhatsApp logged in as 8144850416 and press Send manually.</small>
    </div></td>
    <td>{(o.order_items ?? []).map((i: any, n: number) => <div key={n}>{i.product_name} · {i.color}/{i.size} × {i.quantity}</div>)}</td>
    <td>{formatINR(Number(o.total))}</td>
    <td><span className="pill">{o.payment_method.toUpperCase()} · {o.payment_status}</span></td>
    <td><select value={status} onChange={e => setStatus(e.target.value)}>{stages.map(s => <option key={s} value={s}>{labels[s]}</option>)}</select></td>
    <td><input className="cell-input" placeholder="Courier" value={courier} onChange={e => setCourier(e.target.value)} /></td>
    <td><input className="cell-input" placeholder="Tracking ID" value={tracking} onChange={e => setTracking(e.target.value)} /></td>
    <td><button className="save-cell" disabled={busy} onClick={() => save(o.id, { status, courier_partner: courier, tracking_number: tracking })}><Save size={15} /></button></td>
  </tr>
}

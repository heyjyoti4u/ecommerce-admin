'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'

export type CustomerDetails = { id: string; full_name: string; phone: string; address: string; city: string; state: string; postal_code: string }
const fields = [['full_name', 'Name'], ['phone', 'Mobile number'], ['address', 'Address'], ['city', 'City'], ['state', 'State'], ['postal_code', 'PIN code']] as const

export default function CustomerEditor({ customer, onSaved, onClose }: { customer: CustomerDetails; onSaved: (saved: CustomerDetails) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [form, setForm] = useState(customer)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])

  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const response = await fetch('/api/customers/' + customer.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not save.')
      onSaved(data.customer); onClose()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save.') }
    finally { setBusy(false) }
  }

  return <dialog ref={ref} className="confirm-dialog customer-dialog" onClose={onClose}>
    <form onSubmit={save}>
      <h2>Edit customer details</h2>
      <p>These details are used for all of this customer’s orders.</p>
      {fields.map(([key, label]) => <label key={key}>{label}<input value={form[key] ?? ''} required={key === 'full_name'} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>)}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="confirm-dialog-actions">
        <button type="button" onClick={onClose}>Cancel</button>
        <button type="submit" className="confirm-dialog-yes" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  </dialog>
}

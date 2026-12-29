'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { confirmAction } from '@/lib/confirm'
import CustomerEditor, { type CustomerDetails } from '@/components/customer-editor'

export default function CustomerActions({ customer }: { customer: CustomerDetails }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (!await confirmAction({ title: 'Delete this customer?', text: `${customer.full_name || 'This customer'} and their cancelled orders will be removed for good.`, confirmLabel: 'Delete' })) return
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/customers/' + customer.id, { method: 'DELETE' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not delete.')
      router.refresh()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete.') }
    finally { setBusy(false) }
  }

  return <div className="row-actions">
    <button type="button" className="secondary-button" onClick={() => setEditing(true)}>Edit</button>
    <button type="button" className="danger-button" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete'}</button>
    {error && <small role="alert">{error}</small>}
    {editing && <CustomerEditor customer={customer} onSaved={() => router.refresh()} onClose={() => setEditing(false)} />}
  </div>
}

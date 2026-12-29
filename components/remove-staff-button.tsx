'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { confirmAction } from '@/lib/confirm'
export default function RemoveStaffButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function remove() {
    if (!await confirmAction({ title: 'Remove access?', text: `${name} will no longer be able to open the dashboard.`, confirmLabel: 'Remove' })) return
    setBusy(true)
    try {
      const response = await fetch('/api/staff', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId }) })
      if (!response.ok) throw new Error((await response.json()).error)
      router.refresh()
    } catch (cause) { window.alert(cause instanceof Error ? cause.message : 'Could not remove access.') }
    finally { setBusy(false) }
  }
  return <button type="button" className="secondary-button" disabled={busy} onClick={remove}>Remove</button>
}

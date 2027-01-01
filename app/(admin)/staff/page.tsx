import { redirect } from 'next/navigation'
import { requirePageAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'
import StaffInviteForm from '@/components/staff-invite-form'
import RemoveStaffButton from '@/components/remove-staff-button'

export const dynamic = 'force-dynamic'

export default async function StaffPage() {
  const actor = await requirePageAdmin()
  if (!['owner', 'admin'].includes(actor.role)) redirect('/dashboard')
  const db = getAdminSupabase()
  const { data, error } = await db.from('admin_users').select('user_id,role,created_at').order('created_at')
  if (error) throw new Error(error.message)
  // The sign-in record holds the email; not every staff account has a customer profile.
  const emails = new Map(await Promise.all((data ?? []).map(async (row) => [row.user_id, (await db.auth.admin.getUserById(row.user_id)).data.user?.email] as const)))
  return <div className="page-wrap">
    <div className="page-heading"><div><p className="eyebrow">ACCESS CONTROL</p><h1>Staff access</h1><p className="muted">Manage who can use ORO Operations.</p></div></div>
    <section className="panel" style={{ padding: 22, marginBottom: 18 }}><h2 style={{ fontFamily: 'Georgia', fontWeight: 400 }}>Add or update a staff member</h2><StaffInviteForm /></section>
    <section className="panel"><div className="table-scroll"><table className="cards">
      <thead><tr><th>Account</th><th>Role</th><th>Added</th><th></th></tr></thead>
      <tbody>{(data ?? []).map((row) => {
        const name = emails.get(row.user_id) ?? row.user_id
        const removable = row.user_id !== actor.id && row.role !== 'owner' && (row.role === 'staff' || actor.role === 'owner')
        return <tr key={row.user_id}><td className="card-title">{name}</td><td data-label="Role">{row.role}</td><td data-label="Added">{new Date(row.created_at).toLocaleDateString('en-IN')}</td><td className="card-actions">{removable && <RemoveStaffButton userId={row.user_id} name={name} />}</td></tr>
      })}</tbody>
    </table></div></section>
  </div>
}

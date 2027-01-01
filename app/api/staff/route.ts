import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const problem = (cause: unknown) => {
  if (cause instanceof Error && cause.message === 'UNAUTHORIZED') return fail('UNAUTHORIZED', 401)
  // Database errors are plain objects, not Error instances. Only signed-in staff reach this point.
  const reason = (cause as { message?: string } | null)?.message
  console.error('[admin/staff]', reason ?? cause)
  return fail(reason ? `Could not update staff access: ${reason}` : 'Could not update staff access.', 400)
}

async function findUser(email: string) {
  const db = getAdminSupabase()
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    const user = data.users.find((entry) => entry.email?.toLowerCase() === email)
    if (user || data.users.length < 1000) return user ?? null
  }
  return null
}

/** Gives dashboard access, creating the sign-in or setting its password when one is given. */
export async function POST(request: Request) {
  try {
    const actor = await requireAdmin()
    if (actor.role !== 'owner' && actor.role !== 'admin') return fail('Only an owner or admin can add staff.', 403)
    const body = await request.json()
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const role = body.role === 'admin' ? 'admin' : 'staff'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid staff email.', 400)
    if (password && (password.length < 10 || password.length > 72)) return fail('Use a password of 10 to 72 characters.', 400)

    const db = getAdminSupabase()
    let user = await findUser(email)
    const { data: existing } = user ? await db.from('admin_users').select('role').eq('user_id', user.id).maybeSingle() : { data: null }
    const self = user?.id === actor.id
    // Only an owner manages owners and admins, and nobody changes their own role.
    if (actor.role !== 'owner' && !self && (role === 'admin' || existing?.role === 'owner' || existing?.role === 'admin')) {
      return fail('Only the owner can manage admins.', 403)
    }
    if (!user) {
      if (!password) return fail('This email has no account yet. Enter a password to create one.', 404)
      const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true })
      if (error) throw error
      user = data.user
    } else if (password) {
      const { error } = await db.auth.admin.updateUserById(user.id, { password })
      if (error) throw error
    }
    if (!self && existing?.role !== 'owner') {
      const { error } = await db.from('admin_users').upsert({ user_id: user.id, role }, { onConflict: 'user_id' })
      if (error) throw error
    }
    return NextResponse.json({ ok: true, message: self ? 'Your password was updated.' : `Staff access saved for ${email}.` })
  } catch (cause) { return problem(cause) }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireAdmin()
    if (actor.role !== 'owner' && actor.role !== 'admin') return fail('Only an owner or admin can remove staff.', 403)
    const { userId } = await request.json()
    if (typeof userId !== 'string' || !userId) return fail('Choose a staff member.', 400)
    if (userId === actor.id) return fail('You cannot remove your own access.', 400)
    const db = getAdminSupabase()
    const { data: target } = await db.from('admin_users').select('role').eq('user_id', userId).maybeSingle()
    if (!target) return fail('That person has no access.', 404)
    if (target.role === 'owner' || (target.role === 'admin' && actor.role !== 'owner')) return fail('Only the owner can remove admins.', 403)
    const { error } = await db.from('admin_users').delete().eq('user_id', userId)
    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (cause) { return problem(cause) }
}
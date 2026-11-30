import 'server-only'
import { cookies } from 'next/headers'
import { verifyFirebaseSessionCookie } from '@/lib/firebase/admin'
import { getAdminSupabase } from '@/lib/supabase/admin'

const SESSION_COOKIE = '__session'

export async function getCurrentAdmin() {
  const cookieStore = await cookies()
  const decoded = await verifyFirebaseSessionCookie(cookieStore.get(SESSION_COOKIE)?.value ?? '')
  if (!decoded?.uid) return null

  const db = getAdminSupabase()
  const { data: staff } = await db.from('firebase_admin_users')
    .select('firebase_uid,email,role')
    .eq('firebase_uid', decoded.uid)
    .maybeSingle()
  if (!staff) return null

  const { data: profile } = await db.from('customer_profiles')
    .select('full_name')
    .eq('firebase_uid', decoded.uid)
    .maybeSingle()

  return {
    id: decoded.uid,
    email: decoded.email ?? staff.email,
    name: profile?.full_name || decoded.name || decoded.email || 'ORO staff',
    role: staff.role,
  }
}

export async function requireAdmin() {
  const admin = await getCurrentAdmin()
  if (!admin) throw new Error('UNAUTHORIZED')
  return admin
}

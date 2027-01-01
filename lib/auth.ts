import 'server-only'
import { cache } from 'react'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAdminSupabase, getPublicSupabaseConfig } from '@/lib/supabase/admin'

// cache(): the layout and the page share one lookup per request.
export const getCurrentAdmin = cache(async () => {
  const cookieStore = await cookies()
  const { url, anon } = getPublicSupabaseConfig()
  const authClient = createServerClient(url, anon, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values) => {
        try { values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)) } catch {}
      },
    },
  })
  // getClaims checks the token on this server when the project signs with asymmetric keys,
  // and asks Supabase (as getUser did) when it does not.
  const { data, error } = await authClient.auth.getClaims()
  if (error || !data?.claims?.sub) return null
  const user = { id: data.claims.sub, email: data.claims.email }

  const admin = getAdminSupabase()
  const [{ data: staff }, { data: profile }] = await Promise.all([
    admin.from('admin_users').select('user_id,role').eq('user_id', user.id).maybeSingle(),
    admin.from('customer_profiles').select('id,email,full_name').eq('user_id', user.id).maybeSingle(),
  ])
  if (!staff) return null
  return { id: user.id, email: user.email ?? '', name: profile?.full_name || user.email || 'ORO staff', role: staff.role }
})

/**
 * Every page must call this before it reads data. A check in the layout is not enough:
 * Next.js renders the page alongside the layout, so its data is sent with the redirect.
 */
export async function requirePageAdmin() {
  const admin = await getCurrentAdmin()
  if (!admin) redirect('/login')
  return admin
}

export async function requireAdmin() {
  const admin = await getCurrentAdmin()
  if (!admin) throw new Error('UNAUTHORIZED')
  return admin
}
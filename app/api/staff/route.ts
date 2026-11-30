import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'
import { getFirebaseAdminAuth } from '@/lib/firebase/admin'

export async function POST(request:Request) {
  try {
    const actor = await requireAdmin()
    if (actor.role !== 'owner' && actor.role !== 'admin') {
      return NextResponse.json({error:'Only an owner or admin can add staff.'},{status:403})
    }
    const body = await request.json()
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const role = body.role === 'admin' ? 'admin' : 'staff'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({error:'Enter a valid staff email.'},{status:400})
    }

    const auth = getFirebaseAdminAuth()
    const user = await auth.getUserByEmail(email)
    if (!user.emailVerified) {
      return NextResponse.json({error:'The Firebase account must verify its email before staff access is granted.'},{status:409})
    }
    const db = getAdminSupabase()
    const {error} = await db.from('firebase_admin_users').upsert({
      firebase_uid:user.uid, email, role
    },{onConflict:'firebase_uid'})
    if (error) throw error
    return NextResponse.json({ok:true,message:'Firebase staff access added for '+email+'.'})
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Could not add staff.'
    const status = message === 'UNAUTHORIZED' ? 401 : message.includes('no user record') ? 404 : 400
    return NextResponse.json({error:message},{status})
  }
}

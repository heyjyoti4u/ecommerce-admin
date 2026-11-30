import { NextResponse } from 'next/server'
import { getFirebaseAdminAuth, verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { getAdminSupabase } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
const COOKIE = '__session'

export async function POST(request: Request) {
  try {
    const body = await request.json() as { idToken?: unknown }
    if (typeof body.idToken !== 'string') return NextResponse.json({error:'Firebase sign-in is required.'},{status:401})
    const decoded = await verifyFirebaseIdToken(body.idToken)
    if (!decoded.email || !decoded.email_verified) return NextResponse.json({error:'A verified email address is required.'},{status:403})
    const db = getAdminSupabase()
    const { data: staff } = await db.from('firebase_admin_users')
      .select('firebase_uid,role').eq('firebase_uid',decoded.uid).maybeSingle()
    if (!staff) return NextResponse.json({error:'This account does not have ORO staff access.'},{status:403})
    const expiresIn = 5 * 24 * 60 * 60 * 1000
    const sessionCookie = await getFirebaseAdminAuth().createSessionCookie(body.idToken,{expiresIn})
    const response = NextResponse.json({ok:true})
    response.cookies.set(COOKIE,sessionCookie,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:expiresIn/1000})
    return response
  } catch (error) {
    return NextResponse.json({error:error instanceof Error?error.message:'Could not create admin session.'},{status:401})
  }
}

export async function DELETE() {
  const response = NextResponse.json({ok:true})
  response.cookies.set(COOKIE,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:0})
  return response
}
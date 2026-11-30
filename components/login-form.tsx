'use client'
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { getFirebaseAuth } from '@/lib/firebase/client'

export default function LoginForm() {
  const router = useRouter()
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')

  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const credential = await signInWithEmailAndPassword(getFirebaseAuth(), email.trim().toLowerCase(), password)
      if (!credential.user.emailVerified) throw new Error('Verify your email address before accessing the ORO admin dashboard.')
      const idToken = await credential.user.getIdToken()
      const response = await fetch('/api/session/login', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({idToken})
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'This account does not have ORO staff access.')
      router.replace('/dashboard'); router.refresh()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not sign in.') }
    finally { setBusy(false) }
  }

  return <form className="login-form" onSubmit={submit}>
    {error && <div className="notice error">{error}</div>}
    <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label>
    <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label>
    <button className="primary-button" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
  </form>
}
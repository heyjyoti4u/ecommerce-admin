'use client'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getFirebaseAuth } from '@/lib/firebase/client'

let client: SupabaseClient | undefined

export function getBrowserSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) throw new Error('Supabase URL and anon key are required.')
  client ??= createClient(url, anon, {
    accessToken: async () => {
      const user = getFirebaseAuth().currentUser
      return user ? await user.getIdToken() : undefined
    },
  })
  return client
}

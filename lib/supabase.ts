'use client'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

/** .env.local-এ Supabase-এর ঠিকানা ও anon key দেওয়া আছে কি না */
export const supabaseReady = Boolean(url && anon)

let client: SupabaseClient | null = null

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(url || 'http://localhost:54321', anon || 'missing-anon-key', {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  }
  return client
}

/** লগইন করা সদস্যের access token — সার্ভার API-তে পাঠানোর জন্য */
export async function accessToken(): Promise<string | null> {
  if (!supabaseReady) return null
  const { data } = await supabase().auth.getSession()
  return data.session?.access_token ?? null
}

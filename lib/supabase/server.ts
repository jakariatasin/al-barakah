import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export const serverReady = Boolean(url && anon)

/**
 * পাবলিক পাতা (হোম, প্রকল্প, নথিপত্র, ঘোষণা, যোগাযোগ)-এর জন্য সার্ভার ক্লায়েন্ট।
 * এটি anon key দিয়ে চলে, তাই RLS-ই নিরাপত্তার সীমা।
 */
export function serverDb(): SupabaseClient | null {
  if (!url || !anon) return null
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function serviceDb(): SupabaseClient | null {
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !service) return null
  return createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

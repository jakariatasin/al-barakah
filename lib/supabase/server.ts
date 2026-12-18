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

type QueryResult<T> = { data: T | null; error: { message: string } | null }

/** কোনো ত্রুটি হলেও পাতা যেন ভেঙে না পড়ে */
export async function safe<T>(promise: PromiseLike<QueryResult<T>>, fallback: T): Promise<T> {
  try {
    const { data, error } = await promise
    if (error || data === null) return fallback
    return data
  } catch {
    return fallback
  }
}

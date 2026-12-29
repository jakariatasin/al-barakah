import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'

const PAGE = 1000

type Order = { column: string; ascending?: boolean }

/** PostgREST-এর ১০০০ সারির সীমা পেরিয়ে স্থিতিশীল ক্রমে সব সারি আনে */
export async function fetchAllRows<T>(
  db: SupabaseClient,
  table: string,
  options: {
    select?: string
    orders: Order[]
    eq?: Record<string, string | number | boolean>
    inFilter?: { column: string; values: (string | number)[] }
  },
): Promise<{ data: T[]; error: PostgrestError | null }> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    let query = db.from(table).select(options.select ?? '*')
    if (options.eq) {
      for (const [column, value] of Object.entries(options.eq)) {
        query = query.eq(column, value)
      }
    }
    if (options.inFilter) {
      if (options.inFilter.values.length === 0) return { data: [], error: null }
      query = query.in(options.inFilter.column, options.inFilter.values)
    }
    for (const order of options.orders) {
      query = query.order(order.column, { ascending: order.ascending ?? true })
    }
    const { data, error } = await query.range(from, from + PAGE - 1)
    if (error) return { data: rows, error }
    const page = (data ?? []) as T[]
    rows.push(...page)
    if (page.length < PAGE) break
  }
  return { data: rows, error: null }
}

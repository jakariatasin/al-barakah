import { serverDb } from '@/lib/supabase/server'
import type {
  Announcement,
  DocumentItem,
  Project,
  PublicStats,
  Settings,
} from '@/lib/types'

export const EMPTY_STATS: PublicStats = { members: 0, savings: 0, projects: 0, fund: 0 }

export type LoadResult<T> = {
  data: T
  error: string | null
}

function unavailable(scope: string, error: { message: string } | null): string {
  const message = error?.message ?? 'ডেটাবেজ সংযুক্ত নয়'
  console.error(`[public:${scope}] ${message}`)
  return message
}

/** সার্ভার থেকে পাবলিক পরিসংখ্যান (RLS-নিরাপদ aggregate function) */
export async function getStats(): Promise<LoadResult<PublicStats>> {
  const db = serverDb()
  if (!db) return { data: EMPTY_STATS, error: unavailable('stats', { message: 'Supabase কনফিগার করা হয়নি' }) }
  const { data, error } = await db.rpc('public_stats')
  if (error || !data) return { data: EMPTY_STATS, error: unavailable('stats', error) }
  const raw = data as Record<string, unknown>
  return {
    data: {
      members: Number(raw.members ?? 0),
      savings: Number(raw.savings ?? 0),
      projects: Number(raw.projects ?? 0),
      fund: Number(raw.fund ?? 0),
    },
    error: null,
  }
}

export async function getSettings(): Promise<LoadResult<Settings>> {
  const db = serverDb()
  if (!db) return { data: {}, error: unavailable('settings', { message: 'Supabase কনফিগার করা হয়নি' }) }
  const { data, error } = await db.from('settings').select('key,value').order('key')
  if (error) return { data: {}, error: unavailable('settings', error) }
  const out: Settings = {}
  for (const row of (data ?? []) as { key: string; value: string }[]) {
    out[row.key] = row.value ?? ''
  }
  return { data: out, error: null }
}

export async function getProjects(limit = 60): Promise<LoadResult<Project[]>> {
  const db = serverDb()
  if (!db) return { data: [], error: unavailable('projects', { message: 'Supabase কনফিগার করা হয়নি' }) }
  const { data, error } = await db
    .from('projects')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) return { data: [], error: unavailable('projects', error) }
  return { data: (data ?? []) as Project[], error: null }
}

export async function getDocuments(): Promise<LoadResult<DocumentItem[]>> {
  const db = serverDb()
  if (!db) return { data: [], error: unavailable('documents', { message: 'Supabase কনফিগার করা হয়নি' }) }
  const { data, error } = await db
    .from('documents')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) return { data: [], error: unavailable('documents', error) }
  return { data: (data ?? []) as DocumentItem[], error: null }
}

export async function getNotices(limit = 30): Promise<LoadResult<Announcement[]>> {
  const db = serverDb()
  if (!db) return { data: [], error: unavailable('notices', { message: 'Supabase কনফিগার করা হয়নি' }) }
  const { data, error } = await db
    .from('announcements')
    .select('*')
    .eq('published', true)
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) return { data: [], error: unavailable('notices', error) }
  return { data: (data ?? []) as Announcement[], error: null }
}

export { PROJECT_STATUS } from '@/lib/labels'

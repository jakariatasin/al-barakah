import { serverDb } from '@/lib/supabase/server'
import type {
  Announcement,
  DocumentItem,
  Project,
  PublicStats,
  Settings,
} from '@/lib/types'

export const EMPTY_STATS: PublicStats = { members: 0, savings: 0, projects: 0, fund: 0 }

/** সার্ভার থেকে পাবলিক পরিসংখ্যান (RLS-নিরাপদ aggregate function) */
export async function getStats(): Promise<PublicStats> {
  const db = serverDb()
  if (!db) return EMPTY_STATS
  const { data, error } = await db.rpc('public_stats')
  if (error || !data) return EMPTY_STATS
  const raw = data as Record<string, unknown>
  return {
    members: Number(raw.members ?? 0),
    savings: Number(raw.savings ?? 0),
    projects: Number(raw.projects ?? 0),
    fund: Number(raw.fund ?? 0),
  }
}

export async function getSettings(): Promise<Settings> {
  const db = serverDb()
  if (!db) return {}
  const { data } = await db.from('settings').select('key,value').order('key')
  const out: Settings = {}
  for (const row of (data ?? []) as { key: string; value: string }[]) {
    out[row.key] = row.value ?? ''
  }
  return out
}

export async function getProjects(limit = 60): Promise<Project[]> {
  const db = serverDb()
  if (!db) return []
  const { data } = await db
    .from('projects')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data ?? []) as Project[]
}

export async function getDocuments(): Promise<DocumentItem[]> {
  const db = serverDb()
  if (!db) return []
  const { data } = await db
    .from('documents')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(100)
  return (data ?? []) as DocumentItem[]
}

export async function getNotices(limit = 30): Promise<Announcement[]> {
  const db = serverDb()
  if (!db) return []
  const { data } = await db
    .from('announcements')
    .select('*')
    .eq('published', true)
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data ?? []) as Announcement[]
}

export { PROJECT_STATUS } from '@/lib/labels'

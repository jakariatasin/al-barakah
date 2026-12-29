import { supabase } from '@/lib/supabase'
import type { Announcement, DocumentItem, Project, PublicStats, Settings } from '@/lib/types'
import { EMPTY_STATS, type LoadResult } from '@/lib/content'

function fail<T>(data: T, error: { message: string } | null): LoadResult<T> {
  return { data, error: error?.message ?? 'তথ্য আনা যায়নি' }
}

export async function getMemberStats(): Promise<LoadResult<PublicStats>> {
  const { data, error } = await supabase().rpc('public_stats')
  if (error || !data) return fail(EMPTY_STATS, error)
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

export async function getMemberSettings(): Promise<LoadResult<Settings>> {
  const { data, error } = await supabase().from('settings').select('key,value').order('key')
  if (error) return fail({}, error)
  const out: Settings = {}
  for (const row of (data ?? []) as { key: string; value: string }[]) {
    out[row.key] = row.value ?? ''
  }
  return { data: out, error: null }
}

export async function getMemberProjects(limit = 60): Promise<LoadResult<Project[]>> {
  const { data, error } = await supabase()
    .from('projects')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) return fail([], error)
  return { data: (data ?? []) as Project[], error: null }
}

export async function getMemberDocuments(): Promise<LoadResult<DocumentItem[]>> {
  const { data, error } = await supabase()
    .from('documents')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) return fail([], error)
  return { data: (data ?? []) as DocumentItem[], error: null }
}

export async function getMemberNotices(limit = 30): Promise<LoadResult<Announcement[]>> {
  const { data, error } = await supabase()
    .from('announcements')
    .select('*')
    .eq('published', true)
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) return fail([], error)
  return { data: (data ?? []) as Announcement[], error: null }
}

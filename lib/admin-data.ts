import { supabase } from '@/lib/supabase'
import type {
  Announcement, AuditEntry, Deposit, DocumentItem, Installment, Investment,
  LedgerEntry, Member, Message, Opinion, Project, Settings,
} from '@/lib/types'

export type AdminData = {
  members: Member[]
  deposits: Deposit[]
  messages: Message[]
  investments: Investment[]
  installments: Installment[]
  ledger: LedgerEntry[]
  projects: Project[]
  documents: DocumentItem[]
  announcements: Announcement[]
  opinions: Opinion[]
  audit: AuditEntry[]
  settings: Settings
  total: number
}

export async function loadAdminData(): Promise<{ data: AdminData | null; error: string | null }> {
  const db = supabase()

  // জমার সংখ্যা সবচেয়ে দ্রুত বাড়ে — ১০০০ করে পেজ নিয়ে সর্বোচ্চ ৫০০০টি আনি
  const deposits: Deposit[] = []
  let depositError: { message: string } | null = null
  for (let page = 0; page < 5; page++) {
    const { data, error } = await db
      .from('deposits')
      .select('*')
      .order('created_at', { ascending: false })
      .range(page * 1000, page * 1000 + 999)
    if (error) {
      depositError = error
      break
    }
    const rows = (data ?? []) as Deposit[]
    deposits.push(...rows)
    if (rows.length < 1000) break
  }

  const [members, messages, investments, installments, ledger, projects, documents, announcements, opinions, audit, settings, total] =
    await Promise.all([
      db.from('members').select('*').order('member_no'),
      db.from('messages').select('*').order('created_at', { ascending: false }).limit(200),
      db.from('investments').select('*').order('created_at', { ascending: false }),
      db.from('installments').select('*').order('due_on'),
      db.from('ledger').select('*').order('happened_on', { ascending: false }).limit(1000),
      db.from('projects').select('*').order('created_at', { ascending: false }),
      db.from('documents').select('*').order('created_at', { ascending: false }),
      db.from('announcements').select('*').order('created_at', { ascending: false }),
      db.from('opinions').select('*').order('created_at', { ascending: false }).limit(300),
      db.from('audit_log').select('*').order('created_at', { ascending: false }).limit(200),
      db.from('settings').select('key,value'),
      db.rpc('association_total'),
    ])

  const firstError =
    depositError || members.error || messages.error || investments.error ||
    installments.error || ledger.error || projects.error || documents.error ||
    announcements.error || opinions.error || audit.error || settings.error || total.error

  if (firstError) {
    return {
      data: null,
      error: `${firstError.message} — ডেটাবেজ স্কিমা হালনাগাদ করা হয়েছে কি না দেখুন (supabase/schema.sql)।`,
    }
  }

  const settingsMap: Settings = {}
  for (const row of (settings.data ?? []) as { key: string; value: string }[]) {
    settingsMap[row.key] = row.value ?? ''
  }

  return {
    data: {
      members: (members.data ?? []) as Member[],
      deposits,
      messages: (messages.data ?? []) as Message[],
      investments: (investments.data ?? []) as Investment[],
      installments: (installments.data ?? []) as Installment[],
      ledger: (ledger.data ?? []) as LedgerEntry[],
      projects: (projects.data ?? []) as Project[],
      documents: (documents.data ?? []) as DocumentItem[],
      announcements: (announcements.data ?? []) as Announcement[],
      opinions: (opinions.data ?? []) as Opinion[],
      audit: (audit.data ?? []) as AuditEntry[],
      settings: settingsMap,
      total: Number(total.data ?? 0),
    },
    error: null,
  }
}

/** এক সদস্যের সব জমা */
export function depositsOf(data: AdminData, memberId: string): Deposit[] {
  return data.deposits.filter((d) => d.member_id === memberId)
}

export function memberName(data: AdminData, memberId: string): string {
  return data.members.find((m) => m.id === memberId)?.name ?? 'অজানা সদস্য'
}

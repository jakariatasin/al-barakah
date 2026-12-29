import { supabase } from '@/lib/supabase'
import { fetchAllRows } from '@/lib/pagination'
import type {
  Announcement, AuditEntry, Deposit, DocumentItem, FinanceOverview,
  Installment, Investment, InvestmentTotals, LedgerEntry, LedgerTotals,
  Member, MemberFinanceSummary, Message, MonthlyCollection, Opinion,
  Project, Settings,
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
  summaries: Record<string, MemberFinanceSummary>
  ledgerTotals: LedgerTotals
  overview: FinanceOverview
  monthly: MonthlyCollection[]
  investmentTotals: InvestmentTotals
}

function asSummaryMap(rows: MemberFinanceSummary[] | null): Record<string, MemberFinanceSummary> {
  const map: Record<string, MemberFinanceSummary> = {}
  for (const row of rows ?? []) map[row.member_id] = row
  return map
}

export async function loadAdminData(): Promise<{ data: AdminData | null; error: string | null }> {
  const db = supabase()

  const [
    members, deposits, messages, investments, installments, ledger,
    projects, documents, announcements, opinions, audit, settings, total,
    summaries, ledgerTotals, overview, monthly, investmentTotals,
  ] = await Promise.all([
    fetchAllRows<Member>(db, 'members', { orders: [{ column: 'member_no' }, { column: 'id' }] }),
    fetchAllRows<Deposit>(db, 'deposits', {
      orders: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }],
    }),
    db.from('messages').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(200),
    fetchAllRows<Investment>(db, 'investments', {
      orders: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }],
    }),
    fetchAllRows<Installment>(db, 'installments', {
      orders: [{ column: 'due_on' }, { column: 'id' }],
    }),
    fetchAllRows<LedgerEntry>(db, 'ledger', {
      orders: [{ column: 'happened_on', ascending: false }, { column: 'id', ascending: false }],
    }),
    fetchAllRows<Project>(db, 'projects', {
      orders: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }],
    }),
    fetchAllRows<DocumentItem>(db, 'documents', {
      orders: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }],
    }),
    fetchAllRows<Announcement>(db, 'announcements', {
      orders: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }],
    }),
    fetchAllRows<Opinion>(db, 'opinions', {
      orders: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }],
    }),
    db.from('audit_log').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(200),
    db.from('settings').select('key,value'),
    db.rpc('association_total'),
    db.rpc('admin_member_summaries'),
    db.rpc('admin_ledger_totals'),
    db.rpc('admin_finance_overview'),
    db.rpc('admin_monthly_collections', { p_months: 12 }),
    db.rpc('admin_investment_totals'),
  ])

  const firstError =
    members.error || deposits.error || messages.error || investments.error ||
    installments.error || ledger.error || projects.error || documents.error ||
    announcements.error || opinions.error || audit.error || settings.error ||
    total.error || summaries.error || ledgerTotals.error || overview.error ||
    monthly.error || investmentTotals.error

  if (firstError) {
    return {
      data: null,
      error: `${firstError.message} — ডেটাবেজ মাইগ্রেশন চালানো হয়েছে কি না দেখুন (supabase/migrations)।`,
    }
  }

  const settingsMap: Settings = {}
  for (const row of (settings.data ?? []) as { key: string; value: string }[]) {
    settingsMap[row.key] = row.value ?? ''
  }

  const overviewData = (overview.data ?? {}) as FinanceOverview
  const ledgerData = (ledgerTotals.data ?? overviewData.ledger ?? {
    income: 0, expense: 0, fund: 0, income_count: 0, expense_count: 0,
  }) as LedgerTotals

  return {
    data: {
      members: members.data,
      deposits: deposits.data,
      messages: (messages.data ?? []) as Message[],
      investments: investments.data,
      installments: installments.data,
      ledger: ledger.data,
      projects: projects.data,
      documents: documents.data,
      announcements: announcements.data,
      opinions: opinions.data,
      audit: (audit.data ?? []) as AuditEntry[],
      settings: settingsMap,
      total: Number(total.data ?? overviewData.savings ?? 0),
      summaries: asSummaryMap((summaries.data ?? []) as MemberFinanceSummary[]),
      ledgerTotals: ledgerData,
      overview: {
        savings: Number(overviewData.savings ?? total.data ?? 0),
        collected_this_month: Number(overviewData.collected_this_month ?? 0),
        reversed_count: Number(overviewData.reversed_count ?? 0),
        active_deposit_count: Number(overviewData.active_deposit_count ?? 0),
        ledger: ledgerData,
      },
      monthly: ((monthly.data ?? []) as MonthlyCollection[]).map((row) => ({
        month: String(row.month).slice(0, 10),
        total: Number(row.total ?? 0),
        member_count: Number(row.member_count ?? 0),
      })),
      investmentTotals: (investmentTotals.data ?? {
        pending_count: 0, approved_count: 0, approved_amount: 0, outstanding: 0,
      }) as InvestmentTotals,
    },
    error: null,
  }
}

export function depositsOf(data: AdminData, memberId: string): Deposit[] {
  return data.deposits.filter((d) => d.member_id === memberId)
}

export function memberName(data: AdminData, memberId: string): string {
  return data.members.find((m) => m.id === memberId)?.name ?? 'অজানা সদস্য'
}

export function summaryOf(data: AdminData, memberId: string): MemberFinanceSummary | null {
  return data.summaries[memberId] ?? null
}

export function totalDue(data: AdminData, activeOnly = false): number {
  return data.members.reduce((sum, member) => {
    if (activeOnly && !member.active) return sum
    return sum + Number(data.summaries[member.id]?.due ?? 0)
  }, 0)
}

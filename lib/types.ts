export type Member = {
  id: string
  auth_id: string | null
  member_no: number
  name: string
  phone: string | null
  rate: number
  is_admin: boolean
  active: boolean
  address: string | null
  joined_on: string
  dues_start_on: string
  must_change_password: boolean
  login_status: 'none' | 'pending' | 'approved' | 'rejected'
  login_requested_at?: string | null
  created_at: string
  updated_at?: string
}

export type DepositKind = 'monthly' | 'annual'

export type Deposit = {
  id: number
  member_id: string
  kind: DepositKind
  period: string
  amount: number
  received_on: string | null
  method: string | null
  created_by: string | null
  created_at: string
  reversed_at: string | null
  reversed_by: string | null
  reversal_reason: string | null
  idempotency_key?: string | null
}

export type Message = {
  id: number
  member_id: string
  body: string
  created_at: string
}

export type ProjectStatus = 'planned' | 'ongoing' | 'completed'

export type Project = {
  id: number
  title: string
  summary: string | null
  description: string | null
  status: ProjectStatus
  budget: number | null
  start_on: string | null
  end_on: string | null
  published: boolean
  created_at: string
}

export type DocumentItem = {
  id: number
  title: string
  category: string | null
  url: string
  note: string | null
  published: boolean
  created_at: string
}

export type Announcement = {
  id: number
  title: string
  body: string
  published: boolean
  pinned: boolean
  created_at: string
}

export type OpinionStatus = 'new' | 'read' | 'answered'

export type Opinion = {
  id: number
  member_id: string | null
  name: string
  phone: string | null
  subject: string | null
  body: string
  status: OpinionStatus
  reply: string | null
  replied_at: string | null
  created_at: string
}

export type InvestmentStatus = 'pending' | 'approved' | 'rejected' | 'closed'

export type Investment = {
  id: number
  member_id: string
  amount: number
  purpose: string | null
  status: InvestmentStatus
  requested_on: string
  approved_on: string | null
  approved_by: string | null
  note: string | null
  created_at: string
}

export type Installment = {
  id: number
  investment_id: number
  due_on: string
  amount: number
  paid_on: string | null
  method: string | null
  created_at: string
  cancelled_at?: string | null
  cancelled_by?: string | null
  cancel_reason?: string | null
}

export type LedgerKind = 'income' | 'expense'

export type LedgerEntry = {
  id: number
  kind: LedgerKind
  category: string | null
  amount: number
  happened_on: string
  note: string | null
  created_by: string | null
  created_at: string
  reversed_at?: string | null
  reversed_by?: string | null
  reversal_reason?: string | null
}

export type AuditEntry = {
  id: number
  actor: string | null
  actor_name: string | null
  action: string
  entity: string
  entity_id: string | null
  detail: Record<string, unknown> | null
  created_at: string
}

export type Settings = Record<string, string>

export type MemberFinanceSummary = {
  member_id: string
  savings: number
  paid_keys: string[]
  unpaid_keys: string[]
  paid_count: number
  unpaid_count: number
  due: number
  annual_amount: number
  annual_paid: boolean
  dues_start_on: string
  rate: number
  active: boolean
}

export type LedgerTotals = {
  income: number
  expense: number
  fund: number
  income_count: number
  expense_count: number
}

export type MonthlyCollection = {
  month: string
  total: number
  member_count: number
}

export type FinanceOverview = {
  savings: number
  collected_this_month: number
  reversed_count: number
  active_deposit_count: number
  ledger: LedgerTotals
}

export type InvestmentTotals = {
  pending_count: number
  approved_count: number
  approved_amount: number
  outstanding: number
}

export type PublicStats = {
  members: number
  savings: number
  projects: number
  fund: number
}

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
  created_at: string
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

export type PublicStats = {
  members: number
  savings: number
  projects: number
  fund: number
}

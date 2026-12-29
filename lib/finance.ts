import { START_YEAR, DUE_DAY, ANNUAL_MULTIPLIER } from '@/lib/constants'
import type { Deposit, Installment, Member } from '@/lib/types'

export { START_YEAR, DUE_DAY, ANNUAL_MULTIPLIER }

/** ঢাকার আজকের তারিখ */
export function dhakaToday(now = new Date()): { y: number; m: number; d: number } {
  const s = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
  const [y, m, d] = s.split('-').map(Number)
  return { y, m, d }
}

/** '2026-01-01' → '2026-01' */
export function monthKey(period: string): string {
  return period.slice(0, 7)
}

/** '2026-01' → '2026-01-01' */
export function periodFromKey(key: string): string {
  return `${key}-01`
}

export function monthStart(iso: string | null | undefined): string {
  const key = (iso ?? `${START_YEAR}-01-01`).slice(0, 7)
  return `${key}-01`
}

/**
 * সদস্যের বকেয়া শুরুর মাস থেকে যে মাসগুলোর জমা এখন পর্যন্ত দেয়া উচিত।
 * প্রতি মাসের ১৫ তারিখ পার হলে ওই মাসের জমা বকেয়া হিসেবে ধরা হয়।
 * তারিখ না দিলে পুরোনো নিয়ম: ২০২৬ জানুয়ারি।
 */
export function dueMonthKeys(
  duesStartOn?: string | null,
  now = new Date(),
): string[] {
  const { y, m, d } = dhakaToday(now)
  const end = y * 12 + (m - 1) - (d > DUE_DAY ? 0 : 1)
  const startIso = monthStart(duesStartOn ?? `${START_YEAR}-01-01`)
  const startYear = Number(startIso.slice(0, 4))
  const startMonth = Number(startIso.slice(5, 7))
  const start = startYear * 12 + (startMonth - 1)
  const out: string[] = []
  for (let i = start; i <= end; i++) {
    out.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`)
  }
  return out
}

export type MemberDues = {
  /** বাতিল ছাড়া সব জমা */
  active: Deposit[]
  total: number
  paidKeys: string[]
  unpaidKeys: string[]
  paidCount: number
  due: number
  annualAmount: number
  annualPaid: boolean
}

export function summarize(
  member: Pick<Member, 'rate'> & Partial<Pick<Member, 'dues_start_on' | 'joined_on'>>,
  deposits: Deposit[],
  now = new Date(),
): MemberDues {
  const active = deposits.filter((d) => !d.reversed_at)
  const keys = dueMonthKeys(member.dues_start_on ?? `${START_YEAR}-01-01`, now)
  const paid = new Set(
    active.filter((d) => d.kind === 'monthly').map((d) => monthKey(d.period)),
  )
  const unpaidKeys = keys.filter((k) => !paid.has(k))
  const paidKeys = keys.filter((k) => paid.has(k))
  const year = dhakaToday(now).y
  const annualAmount = Number(member.rate) * ANNUAL_MULTIPLIER
  const annualPaid = active.some(
    (d) => d.kind === 'annual' && Number(d.period.slice(0, 4)) === year,
  )
  return {
    active,
    total: active.reduce((sum, d) => sum + Number(d.amount), 0),
    paidKeys,
    unpaidKeys,
    paidCount: paidKeys.length,
    due: unpaidKeys.length * Number(member.rate),
    annualAmount,
    annualPaid,
  }
}

export function nextMemberNo(members: { member_no: number }[]): number {
  return members.reduce((max, m) => Math.max(max, m.member_no), 0) + 1
}

export function investmentSummary(
  investmentId: number,
  installments: Pick<Installment, 'id' | 'investment_id' | 'due_on' | 'amount' | 'paid_on' | 'cancelled_at'>[],
  investmentAmount?: number,
) {
  const list = installments.filter(
    (i) => i.investment_id === investmentId && !i.cancelled_at,
  )
  const total = list.reduce((s, i) => s + Number(i.amount), 0)
  const paid = list.filter((i) => i.paid_on).reduce((s, i) => s + Number(i.amount), 0)
  const unpaid = total - paid
  const unscheduled = investmentAmount != null ? Math.max(Number(investmentAmount) - total, 0) : 0
  return { list, total, paid, due: unpaid + unscheduled, unpaid, unscheduled }
}

/** কোন মাসগুলো পরের জমায় পূরণ হবে — নিশ্চিতকরণের জন্য স্থানীয় পূর্বরূপ */
export function previewMonthlyPeriods(
  member: Pick<Member, 'dues_start_on'>,
  deposits: Deposit[],
  months: number,
): string[] {
  const start = monthStart(member.dues_start_on ?? `${START_YEAR}-01-01`)
  const active = deposits.filter((d) => d.kind === 'monthly' && !d.reversed_at)
  const paid = new Set(active.map((d) => d.period.slice(0, 10)))
  const last = active.reduce((max, d) => (d.period > max ? d.period : max), '')
  const lastDate = last || start
  const out: string[] = []
  const [sy, sm] = start.split('-').map(Number)
  let cursor = sy * 12 + (sm - 1)
  const [ly, lm] = lastDate.slice(0, 10).split('-').map(Number)
  const end = Math.max(ly * 12 + (lm - 1), sy * 12 + (sm - 1)) + months
  while (cursor <= end && out.length < months) {
    const period = `${Math.floor(cursor / 12)}-${String((cursor % 12) + 1).padStart(2, '0')}-01`
    if (!paid.has(period)) out.push(period)
    cursor += 1
  }
  return out
}

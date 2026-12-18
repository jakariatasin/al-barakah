import { START_YEAR, DUE_DAY, ANNUAL_MULTIPLIER } from '@/lib/constants'
import type { Deposit, Installment, Member } from '@/lib/types'

export { START_YEAR, DUE_DAY, ANNUAL_MULTIPLIER }

/** ঢাকার আজকের তারিখ */
export function dhakaToday(): { y: number; m: number; d: number } {
  const s = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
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

/**
 * ২০২৬ জানুয়ারি থেকে যে মাসগুলোর জমা এখন পর্যন্ত দেয়া উচিত।
 * প্রতি মাসের ১৫ তারিখ পার হলে ওই মাসের জমা বকেয়া হিসেবে ধরা হয়।
 */
export function dueMonthKeys(): string[] {
  const { y, m, d } = dhakaToday()
  const end = y * 12 + (m - 1) - (d > DUE_DAY ? 0 : 1)
  const start = START_YEAR * 12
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
  member: Pick<Member, 'rate'>,
  deposits: Deposit[],
): MemberDues {
  const active = deposits.filter((d) => !d.reversed_at)
  const keys = dueMonthKeys()
  const paid = new Set(
    active.filter((d) => d.kind === 'monthly').map((d) => monthKey(d.period)),
  )
  const unpaidKeys = keys.filter((k) => !paid.has(k))
  const paidKeys = keys.filter((k) => paid.has(k))
  const year = dhakaToday().y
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
  installments: Pick<Installment, 'id' | 'investment_id' | 'due_on' | 'amount' | 'paid_on'>[],
) {
  const list = installments.filter((i) => i.investment_id === investmentId)
  const total = list.reduce((s, i) => s + Number(i.amount), 0)
  const paid = list.filter((i) => i.paid_on).reduce((s, i) => s + Number(i.amount), 0)
  return { list, total, paid, due: total - paid }
}

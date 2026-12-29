import { describe, expect, it } from 'vitest'
import {
  dueMonthKeys,
  investmentSummary,
  previewMonthlyPeriods,
  summarize,
} from '@/lib/finance'
import type { Deposit } from '@/lib/types'

function deposit(partial: Partial<Deposit> & Pick<Deposit, 'kind' | 'period' | 'amount'>): Deposit {
  return {
    id: 1,
    member_id: 'm1',
    received_on: partial.period,
    method: 'নগদ',
    created_by: null,
    created_at: '2026-01-01T00:00:00Z',
    reversed_at: null,
    reversed_by: null,
    reversal_reason: null,
    ...partial,
  }
}

describe('dueMonthKeys', () => {
  it('defaults to January 2026 and excludes the current month on or before the 15th', () => {
    const keys = dueMonthKeys(undefined, new Date('2026-03-15T06:00:00+06:00'))
    expect(keys).toEqual(['2026-01', '2026-02'])
  })

  it('includes the current month after the 15th in Dhaka', () => {
    const keys = dueMonthKeys('2026-01-01', new Date('2026-03-16T06:00:00+06:00'))
    expect(keys).toEqual(['2026-01', '2026-02', '2026-03'])
  })

  it('starts from a later joining month', () => {
    const keys = dueMonthKeys('2026-06-20', new Date('2026-08-16T06:00:00+06:00'))
    expect(keys).toEqual(['2026-06', '2026-07', '2026-08'])
  })
})

describe('summarize', () => {
  it('counts unpaid months from the member dues start and ignores reversed deposits', () => {
    const now = new Date('2026-03-16T06:00:00+06:00')
    const result = summarize(
      { rate: 1000, dues_start_on: '2026-01-01' },
      [
        deposit({ kind: 'monthly', period: '2026-01-01', amount: 1000 }),
        deposit({ id: 2, kind: 'monthly', period: '2026-02-01', amount: 1000, reversed_at: '2026-02-20T00:00:00Z' }),
        deposit({ id: 3, kind: 'annual', period: '2026-01-01', amount: 5000 }),
      ],
      now,
    )
    expect(result.paidKeys).toEqual(['2026-01'])
    expect(result.unpaidKeys).toEqual(['2026-02', '2026-03'])
    expect(result.due).toBe(2000)
    expect(result.total).toBe(6000)
    expect(result.annualPaid).toBe(true)
  })

  it('does not charge months before a later dues start', () => {
    const now = new Date('2026-08-16T06:00:00+06:00')
    const result = summarize(
      { rate: 2000, dues_start_on: '2026-07-01' },
      [],
      now,
    )
    expect(result.unpaidKeys).toEqual(['2026-07', '2026-08'])
    expect(result.due).toBe(4000)
  })
})

describe('previewMonthlyPeriods', () => {
  it('fills the earliest unpaid months first', () => {
    const periods = previewMonthlyPeriods(
      { dues_start_on: '2026-01-01' },
      [deposit({ kind: 'monthly', period: '2026-01-01', amount: 1000 })],
      2,
    )
    expect(periods).toEqual(['2026-02-01', '2026-03-01'])
  })
})

describe('investmentSummary', () => {
  it('counts unscheduled remainder as outstanding', () => {
    const summary = investmentSummary(
      9,
      [
        { id: 1, investment_id: 9, due_on: '2026-04-01', amount: 5000, paid_on: '2026-04-01' },
        { id: 2, investment_id: 9, due_on: '2026-05-01', amount: 5000, paid_on: null },
      ],
      20000,
    )
    expect(summary.unpaid).toBe(5000)
    expect(summary.unscheduled).toBe(10000)
    expect(summary.due).toBe(15000)
  })
})

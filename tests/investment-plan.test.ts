import { describe, expect, it } from 'vitest'
import { addMonthsISO, installmentPlan, splitInstallments } from '@/lib/investment-plan'

describe('splitInstallments', () => {
  it('splits evenly when the amount divides cleanly', () => {
    expect(splitInstallments(10000, 4)).toEqual([2500, 2500, 2500, 2500])
  })

  it('puts leftover paisa on the last installment', () => {
    expect(splitInstallments(100, 3)).toEqual([33.33, 33.33, 33.34])
  })

  it('rejects a plan that would create a zero installment', () => {
    expect(splitInstallments(0.01, 2)).toEqual([])
  })
})

describe('installmentPlan', () => {
  it('schedules monthly dates from the first due date', () => {
    expect(installmentPlan(9000, 3, '2026-01-31')).toEqual([
      { amount: 3000, due_on: '2026-01-31' },
      { amount: 3000, due_on: '2026-02-28' },
      { amount: 3000, due_on: '2026-03-31' },
    ])
  })

  it('keeps 31 January across a leap February', () => {
    expect(addMonthsISO('2028-01-31', 1)).toBe('2028-02-29')
  })
})

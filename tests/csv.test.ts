import { describe, expect, it } from 'vitest'
import { csvCell } from '@/lib/csv'

describe('csvCell', () => {
  it('neutralizes spreadsheet formulas in text cells', () => {
    expect(csvCell('=1+1')).toBe(`"'=1+1"`)
    expect(csvCell('+cmd')).toBe(`"'+cmd"`)
  })

  it('leaves numeric values unchanged', () => {
    expect(csvCell(1000)).toBe('"1000"')
    expect(csvCell(-5)).toBe('"-5"')
  })
})

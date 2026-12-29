import { describe, expect, it } from 'vitest'
import { dateLabel, timestampDateLabel, timestampDateShort } from '@/lib/format'

describe('Dhaka date formatting', () => {
  it('keeps date-only values on the same calendar day', () => {
    expect(dateLabel('2026-01-01')).toBe('১ জানুয়ারি ২০২৬')
  })

  it('converts UTC timestamps to the Dhaka calendar date', () => {
    // ২০২৬-০১-০১ ২০:৩০ UTC = ২০২৬-০১-০২ ০২:৩০ ঢাকা
    expect(timestampDateLabel('2026-01-01T20:30:00.000Z')).toBe('২ জানুয়ারি ২০২৬')
    expect(timestampDateShort('2026-01-01T20:30:00.000Z')).toBe('০২/০১/২০২৬')
  })
})

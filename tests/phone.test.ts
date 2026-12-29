import { describe, expect, it } from 'vitest'
import { normalizeBdPhone } from '@/lib/phone'

describe('normalizeBdPhone', () => {
  it('accepts local, spaced, dashed, and +880 forms', () => {
    expect(normalizeBdPhone('01989542073')).toBe('01989542073')
    expect(normalizeBdPhone('01989 542 073')).toBe('01989542073')
    expect(normalizeBdPhone('01989-542-073')).toBe('01989542073')
    expect(normalizeBdPhone('+8801989542073')).toBe('01989542073')
    expect(normalizeBdPhone('8801989542073')).toBe('01989542073')
  })

  it('rejects numbers that are not Bangladeshi mobiles', () => {
    expect(normalizeBdPhone('12345')).toBeNull()
    expect(normalizeBdPhone('01212345678')).toBeNull()
    expect(normalizeBdPhone('')).toBeNull()
  })
})

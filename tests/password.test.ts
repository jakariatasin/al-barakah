import { describe, expect, it } from 'vitest'
import { passwordIssue } from '@/lib/password'

describe('passwordIssue', () => {
  it('rejects short or letter-only passwords', () => {
    expect(passwordIssue('short1')).toBeTruthy()
    expect(passwordIssue('abcdefghij')).toBeTruthy()
  })

  it('accepts a long password with letters and digits', () => {
    expect(passwordIssue('barakah2026')).toBeNull()
  })
})

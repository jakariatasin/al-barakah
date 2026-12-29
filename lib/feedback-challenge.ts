import { createHmac, timingSafeEqual } from 'crypto'

const WINDOW_MS = 10 * 60 * 1000

function secret(): string {
  return process.env.FEEDBACK_HMAC_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
}

export function issueChallenge(): { a: number; b: number; token: string } | null {
  const key = secret()
  if (!key) return null
  const a = 2 + Math.floor(Math.random() * 8)
  const b = 2 + Math.floor(Math.random() * 8)
  const exp = Date.now() + WINDOW_MS
  const payload = `${a}.${b}.${exp}`
  const sig = createHmac('sha256', key).update(payload).digest('hex')
  return { a, b, token: `${payload}.${sig}` }
}

export function verifyChallenge(token: string, answer: number): boolean {
  const key = secret()
  if (!key) return false
  const parts = token.split('.')
  if (parts.length !== 4) return false
  const [a, b, exp, sig] = parts
  const payload = `${a}.${b}.${exp}`
  const expected = createHmac('sha256', key).update(payload).digest('hex')
  const left = Buffer.from(sig)
  const right = Buffer.from(expected)
  if (left.length !== right.length || !timingSafeEqual(left, right)) return false
  if (Number(exp) < Date.now()) return false
  return Number(a) + Number(b) === Number(answer)
}

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { verifyChallenge } from '@/lib/feedback-challenge'

export const dynamic = 'force-dynamic'

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(15).optional().nullable(),
  subject: z.string().trim().max(120).optional().nullable(),
  body: z.string().trim().min(10).max(2000),
  website: z.string().optional(),
  challenge_token: z.string().min(8),
  challenge_answer: z.coerce.number().int(),
  member_id: z.string().uuid().optional().nullable(),
})

function clientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown'
  )
}

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon || !service) {
    return NextResponse.json({ error: 'সার্ভার কনফিগার করা হয়নি।' }, { status: 500 })
  }

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json({ error: 'অনুরোধ পড়া যায়নি।' }, { status: 400 })
  }

  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ error: 'নাম ও অন্তত ১০ অক্ষরের বার্তা লিখুন।' }, { status: 400 })
  }
  if (parsed.data.website) {
    return NextResponse.json({ ok: true })
  }
  if (!verifyChallenge(parsed.data.challenge_token, parsed.data.challenge_answer)) {
    return NextResponse.json({ error: 'যাচাইয়ের উত্তর সঠিক নয়। আবার চেষ্টা করুন।' }, { status: 400 })
  }

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
  const ip = clientIp(req)
  const windowStart = new Date(Math.floor(Date.now() / (15 * 60 * 1000)) * 15 * 60 * 1000).toISOString()
  const bucket = `feedback:${ip}`

  const { data: existing } = await db
    .from('request_limits')
    .select('hit_count')
    .eq('bucket', bucket)
    .eq('window_start', windowStart)
    .maybeSingle()

  if ((existing?.hit_count ?? 0) >= 5) {
    return NextResponse.json({ error: 'অল্প সময়ে অনেকবার বার্তা পাঠানো হয়েছে। একটু পরে চেষ্টা করুন।' }, { status: 429 })
  }

  if (existing) {
    await db.from('request_limits').update({ hit_count: existing.hit_count + 1 }).eq('bucket', bucket).eq('window_start', windowStart)
  } else {
    await db.from('request_limits').insert({ bucket, window_start: windowStart, hit_count: 1 })
  }

  let memberId: string | null = null
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (token) {
    const userDb = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: userData } = await userDb.auth.getUser(token)
    if (userData.user) {
      const { data: member } = await db
        .from('members')
        .select('id,active')
        .eq('auth_id', userData.user.id)
        .maybeSingle()
      if (member?.active) memberId = member.id
    }
  }

  const { error } = await db.from('opinions').insert({
    member_id: memberId,
    name: parsed.data.name,
    phone: parsed.data.phone || null,
    subject: parsed.data.subject || null,
    body: parsed.data.body,
  })
  if (error) {
    return NextResponse.json({ error: 'বার্তা পাঠানো যায়নি। একটু পরে আবার চেষ্টা করুন।' }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}

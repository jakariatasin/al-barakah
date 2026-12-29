import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { normalizeBdPhone } from '@/lib/phone'

export const dynamic = 'force-dynamic'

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
  const phone = normalizeBdPhone(String((raw as { phone?: string })?.phone ?? ''))
  if (!phone) {
    return NextResponse.json({
      eligible: false,
      message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন (যেমন 01712345678)।',
    })
  }

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
  const ip = clientIp(req)
  const windowStart = new Date(Math.floor(Date.now() / (15 * 60 * 1000)) * 15 * 60 * 1000).toISOString()
  const bucket = `signup-ip:${ip}`
  const { data: existing } = await db
    .from('request_limits')
    .select('hit_count')
    .eq('bucket', bucket)
    .eq('window_start', windowStart)
    .maybeSingle()
  if ((existing?.hit_count ?? 0) >= 12) {
    return NextResponse.json(
      { eligible: false, message: 'অল্প সময়ে অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।' },
      { status: 429 },
    )
  }
  if (existing) {
    await db.from('request_limits').update({ hit_count: existing.hit_count + 1 }).eq('bucket', bucket).eq('window_start', windowStart)
  } else {
    await db.from('request_limits').insert({ bucket, window_start: windowStart, hit_count: 1 })
  }

  const anonDb = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await anonDb.rpc('check_signup_eligibility', { p_phone: phone })
  if (error) {
    return NextResponse.json({ eligible: false, message: 'নম্বর যাচাই করা যায়নি। একটু পরে চেষ্টা করুন।' }, { status: 400 })
  }
  return NextResponse.json(data)
}

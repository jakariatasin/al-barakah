import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { CONTACT_EMAIL_DOMAIN } from '@/lib/constants'
import { passwordIssue } from '@/lib/password'
import { normalizeBdPhone } from '@/lib/phone'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !service) {
    return NextResponse.json({ error: 'সার্ভার কনফিগার করা হয়নি।' }, { status: 500 })
  }

  let raw: { phone?: string; password?: string; confirm?: string }
  try {
    raw = (await req.json()) as { phone?: string; password?: string; confirm?: string }
  } catch {
    return NextResponse.json({ error: 'অনুরোধ পড়া যায়নি।' }, { status: 400 })
  }

  const phone = normalizeBdPhone(raw.phone)
  const password = String(raw.password ?? '')
  if (!phone) {
    return NextResponse.json({ error: 'সঠিক মোবাইল নম্বর লিখুন।' }, { status: 400 })
  }
  if (password !== String(raw.confirm ?? '')) {
    return NextResponse.json({ error: 'দুইবার লেখা পাসওয়ার্ড মেলেনি।' }, { status: 400 })
  }
  const issue = passwordIssue(password)
  if (issue) return NextResponse.json({ error: issue }, { status: 400 })

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: eligibility, error: checkError } = await db.rpc('check_signup_eligibility', { p_phone: phone })
  if (checkError) {
    return NextResponse.json({ error: 'নম্বর যাচাই করা যায়নি।' }, { status: 400 })
  }
  const result = eligibility as { eligible?: boolean; message?: string }
  if (!result?.eligible) {
    return NextResponse.json({ error: result?.message || 'এই নম্বরে সাইন আপ করা যাবে না।' }, { status: 400 })
  }

  const { data: created, error: createError } = await db.auth.admin.createUser({
    email: `${phone}@${CONTACT_EMAIL_DOMAIN}`,
    password,
    email_confirm: true,
  })
  if (createError || !created.user) {
    const message = /already|registered|exists/i.test(createError?.message ?? '')
      ? 'এই নম্বরে ইতিমধ্যে লগইন অ্যাকাউন্ট আছে। লগইন করুন।'
      : 'অ্যাকাউন্ট তৈরি হয়নি। একটু পরে চেষ্টা করুন।'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  const { data: attached, error: attachError } = await db.rpc('attach_signup', {
    p_auth: created.user.id,
    p_phone: phone,
  })
  if (attachError) {
    await db.auth.admin.deleteUser(created.user.id)
    return NextResponse.json({ error: attachError.message }, { status: 400 })
  }

  const row = attached as { login_status?: string; name?: string }
  return NextResponse.json({
    ok: true,
    login_status: row.login_status,
    name: row.name,
    message:
      row.login_status === 'approved'
        ? 'অ্যাকাউন্ট তৈরি হয়েছে। এখন লগইন করুন।'
        : 'আপনার আইডি অনুমোদনের জন্য অ্যাডমিনের কাছে পাঠানো হয়েছে',
  })
}

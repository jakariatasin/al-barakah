import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { CONTACT_EMAIL_DOMAIN } from '@/lib/constants'

export const dynamic = 'force-dynamic'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY

type Guard =
  | { error: NextResponse }
  | { db: SupabaseClient; me: { id: string; name: string; is_admin: boolean }; userId: string }

async function guard(req: NextRequest): Promise<Guard> {
  if (!URL || !ANON || !SERVICE) {
    return {
      error: NextResponse.json(
        { error: 'সার্ভারে SUPABASE_SERVICE_ROLE_KEY সেট করা হয়নি। .env.local দেখুন।' },
        { status: 500 },
      ),
    }
  }

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) {
    return { error: NextResponse.json({ error: 'লগইন প্রয়োজন।' }, { status: 401 }) }
  }

  const userDb = createClient(URL, ANON, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await userDb.auth.getUser(token)
  if (userError || !userData.user) {
    return { error: NextResponse.json({ error: 'সেশন বৈধ নয়, আবার লগইন করুন।' }, { status: 401 }) }
  }

  const db = createClient(URL, SERVICE, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: me } = await db
    .from('members')
    .select('id,name,is_admin')
    .eq('auth_id', userData.user.id)
    .maybeSingle()

  if (!me?.is_admin) {
    return { error: NextResponse.json({ error: 'এই কাজের অনুমতি নেই।' }, { status: 403 }) }
  }

  return { db, me, userId: userData.user.id }
}

function digits(value: unknown): string {
  return String(value ?? '').replace(/[^0-9]/g, '')
}

function validPhone(phone: string): boolean {
  return /^01[3-9][0-9]{8}$/.test(phone)
}

function authEmail(phone: string): string {
  return `${phone}@${CONTACT_EMAIL_DOMAIN}`
}

function friendlyAuthError(message: string): string {
  if (/already been registered|already exists|duplicate/i.test(message)) {
    return 'এই মোবাইল নম্বরে ইতিমধ্যে একটি লগইন অ্যাকাউন্ট আছে।'
  }
  if (/password/i.test(message) && /least/i.test(message)) {
    return 'পাসওয়ার্ড খুব ছোট — অন্তত ৬ অক্ষর দিন।'
  }
  return message
}

async function audit(
  db: SupabaseClient,
  me: { id: string; name: string },
  action: string,
  entityId: string,
  detail: Record<string, unknown>,
) {
  await db.from('audit_log').insert({
    actor: me.id,
    actor_name: me.name,
    action,
    entity: 'members',
    entity_id: entityId,
    detail,
  })
}

type Body = Record<string, unknown>

/** নতুন সদস্য + লগইন অ্যাকাউন্ট */
export async function POST(req: NextRequest) {
  const g = await guard(req)
  if ('error' in g) return g.error
  const { db, me } = g

  let body: Body
  try {
    body = (await req.json()) as Body
  } catch {
    return NextResponse.json({ error: 'অনুরোধ পড়া যায়নি।' }, { status: 400 })
  }

  const memberNo = Number(body.member_no)
  const name = String(body.name ?? '').trim()
  const phone = digits(body.phone)
  const rate = Number(body.rate)
  const password = String(body.password ?? '')
  const isAdmin = Boolean(body.is_admin)
  const address = String(body.address ?? '').trim()

  if (name.length < 2) return NextResponse.json({ error: 'সদস্যের নাম লিখুন।' }, { status: 400 })
  if (!validPhone(phone)) {
    return NextResponse.json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন 01712345678)।' }, { status: 400 })
  }
  if (!Number.isInteger(memberNo) || memberNo < 1) {
    return NextResponse.json({ error: 'সদস্য নম্বর সঠিক নয়।' }, { status: 400 })
  }
  if (rate !== 1000 && rate !== 2000) {
    return NextResponse.json({ error: 'মাসিক হার ১০০০ বা ২০০০ হতে হবে।' }, { status: 400 })
  }
  if (password.length < 6) {
    return NextResponse.json({ error: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।' }, { status: 400 })
  }

  const { data: duplicate } = await db
    .from('members')
    .select('id,member_no,phone')
    .or(`member_no.eq.${memberNo},phone.eq.${phone}`)
    .maybeSingle()

  if (duplicate) {
    return NextResponse.json(
      {
        error: duplicate.member_no === memberNo
          ? `সদস্য নম্বর ${memberNo} ইতিমধ্যে ব্যবহৃত।`
          : 'এই মোবাইল নম্বরে সদস্য আগেই আছেন।',
      },
      { status: 400 },
    )
  }

  const { data: created, error: createError } = await db.auth.admin.createUser({
    email: authEmail(phone),
    password,
    email_confirm: true,
  })
  if (createError || !created.user) {
    return NextResponse.json(
      { error: friendlyAuthError(createError?.message ?? 'লগইন অ্যাকাউন্ট তৈরি হয়নি।') },
      { status: 400 },
    )
  }

  const { data: row, error: insertError } = await db
    .from('members')
    .insert({
      member_no: memberNo,
      name,
      phone,
      rate,
      is_admin: isAdmin,
      active: true,
      address: address || null,
      auth_id: created.user.id,
    })
    .select()
    .single()

  if (insertError) {
    await db.auth.admin.deleteUser(created.user.id)
    return NextResponse.json({ error: insertError.message }, { status: 400 })
  }

  await audit(db, me, 'INSERT', row.id, { name, phone, rate, is_admin: isAdmin })

  return NextResponse.json({ member: row })
}

/** সদস্যের তথ্য / পাসওয়ার্ড সংশোধন */
export async function PATCH(req: NextRequest) {
  const g = await guard(req)
  if ('error' in g) return g.error
  const { db, me } = g

  let body: Body
  try {
    body = (await req.json()) as Body
  } catch {
    return NextResponse.json({ error: 'অনুরোধ পড়া যায়নি।' }, { status: 400 })
  }

  const id = String(body.id ?? '')
  if (!id) return NextResponse.json({ error: 'সদস্য আইডি নেই।' }, { status: 400 })

  const { data: current, error: readError } = await db.from('members').select('*').eq('id', id).maybeSingle()
  if (readError || !current) {
    return NextResponse.json({ error: 'সদস্য পাওয়া যায়নি।' }, { status: 404 })
  }

  const name = body.name !== undefined ? String(body.name).trim() : current.name
  const phoneProvided = body.phone !== undefined
  const phone = phoneProvided ? digits(body.phone) : current.phone
  const memberNo = body.member_no !== undefined ? Number(body.member_no) : current.member_no
  const rate = body.rate !== undefined ? Number(body.rate) : Number(current.rate)
  const isAdmin = body.is_admin !== undefined ? Boolean(body.is_admin) : current.is_admin
  const active = body.active !== undefined ? Boolean(body.active) : current.active
  const address = body.address !== undefined ? String(body.address).trim() : current.address
  const password = body.password ? String(body.password) : ''

  if (name.length < 2) return NextResponse.json({ error: 'সদস্যের নাম লিখুন।' }, { status: 400 })
  if (!Number.isInteger(memberNo) || memberNo < 1) {
    return NextResponse.json({ error: 'সদস্য নম্বর সঠিক নয়।' }, { status: 400 })
  }
  if (phoneProvided && !validPhone(phone)) {
    return NextResponse.json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' }, { status: 400 })
  }
  if (rate !== 1000 && rate !== 2000) {
    return NextResponse.json({ error: 'মাসিক হার ১০০০ বা ২০০০ হতে হবে।' }, { status: 400 })
  }
  if (password && password.length < 6) {
    return NextResponse.json({ error: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।' }, { status: 400 })
  }
  if (me.id === id && !isAdmin) {
    return NextResponse.json({ error: 'নিজের অ্যাডমিন অনুমতি সরানো যাবে না।' }, { status: 400 })
  }

  if (phoneProvided && phone !== current.phone) {
    const { data: phoneTaken } = await db
      .from('members')
      .select('id')
      .eq('phone', phone)
      .neq('id', id)
      .maybeSingle()
    if (phoneTaken) {
      return NextResponse.json({ error: 'এই মোবাইল নম্বরে অন্য সদস্য আছেন।' }, { status: 400 })
    }
  }

  if (memberNo !== current.member_no) {
    const { data: noTaken } = await db
      .from('members')
      .select('id')
      .eq('member_no', memberNo)
      .neq('id', id)
      .maybeSingle()
    if (noTaken) {
      return NextResponse.json({ error: `সদস্য নম্বর ${memberNo} ইতিমধ্যে ব্যবহৃত।` }, { status: 400 })
    }
  }

  let authId: string | null = current.auth_id

  if (!authId && password) {
    if (!validPhone(phone)) {
      return NextResponse.json(
        { error: 'লগইন অ্যাকাউন্ট তৈরির আগে সঠিক মোবাইল নম্বর দিন।' },
        { status: 400 },
      )
    }
    const { data: created, error: createError } = await db.auth.admin.createUser({
      email: authEmail(phone),
      password,
      email_confirm: true,
    })
    if (createError || !created.user) {
      return NextResponse.json(
        { error: friendlyAuthError(createError?.message ?? 'লগইন অ্যাকাউন্ট তৈরি হয়নি।') },
        { status: 400 },
      )
    }
    authId = created.user.id
  } else if (authId) {
    const changes: { password?: string; email?: string; email_confirm?: boolean } = {}
    if (password) changes.password = password
    if (phoneProvided && phone !== current.phone) {
      changes.email = authEmail(phone)
      changes.email_confirm = true
    }
    if (Object.keys(changes).length > 0) {
      const { error: updateError } = await db.auth.admin.updateUserById(authId, changes)
      if (updateError) {
        return NextResponse.json({ error: friendlyAuthError(updateError.message) }, { status: 400 })
      }
    }
  }

  const { data: row, error: updateError2 } = await db
    .from('members')
    .update({
      member_no: memberNo,
      name,
      phone: phone || null,
      rate,
      is_admin: isAdmin,
      active,
      address: address || null,
      auth_id: authId,
    })
    .eq('id', id)
    .select()
    .single()

  if (updateError2) {
    return NextResponse.json({ error: updateError2.message }, { status: 400 })
  }

  await audit(db, me, 'UPDATE', id, {
    name,
    phone,
    rate,
    is_admin: isAdmin,
    active,
    password_changed: Boolean(password),
  })

  return NextResponse.json({ member: row })
}

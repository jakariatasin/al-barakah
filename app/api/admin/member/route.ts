import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { CONTACT_EMAIL_DOMAIN } from '@/lib/constants'
import { passwordIssue } from '@/lib/password'

export const dynamic = 'force-dynamic'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY

const phoneSchema = z.string().regex(/^01[3-9][0-9]{8}$/)

const createSchema = z.object({
  member_no: z.number().int().min(1),
  name: z.string().trim().min(2).max(100),
  phone: z.string(),
  rate: z.union([z.literal(1000), z.literal(2000)]),
  password: z.string(),
  is_admin: z.boolean(),
  active: z.boolean().optional(),
  address: z.string().trim().max(200).optional(),
  joined_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dues_start_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})

const patchSchema = z.object({
  id: z.string().uuid(),
  member_no: z.number().int().min(1).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().optional(),
  rate: z.union([z.literal(1000), z.literal(2000)]).optional(),
  password: z.string().optional(),
  is_admin: z.boolean().optional(),
  active: z.boolean().optional(),
  address: z.string().trim().max(200).optional(),
  joined_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dues_start_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  updated_at: z.string().optional(),
})

type Guard =
  | { error: NextResponse }
  | { db: SupabaseClient; me: { id: string; name: string; is_admin: boolean; active: boolean }; userId: string }

function dhakaTodayISO(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
}

function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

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
  const { data: me, error: meError } = await db
    .from('members')
    .select('id,name,is_admin,active')
    .eq('auth_id', userData.user.id)
    .maybeSingle()

  if (meError) {
    return { error: NextResponse.json({ error: 'অনুমতি যাচাই করা যায়নি।' }, { status: 500 }) }
  }
  if (!me?.is_admin || !me.active) {
    return { error: NextResponse.json({ error: 'এই কাজের অনুমতি নেই।' }, { status: 403 }) }
  }

  return { db, me, userId: userData.user.id }
}

function digits(value: unknown): string {
  return String(value ?? '').replace(/[^0-9]/g, '')
}

function authEmail(phone: string): string {
  return `${phone}@${CONTACT_EMAIL_DOMAIN}`
}

function friendlyAuthError(message: string): string {
  if (/already been registered|already exists|duplicate/i.test(message)) {
    return 'এই মোবাইল নম্বরে ইতিমধ্যে একটি লগইন অ্যাকাউন্ট আছে।'
  }
  if (/password/i.test(message) && /least|short|weak/i.test(message)) {
    return 'পাসওয়ার্ড খুব ছোট বা দুর্বল।'
  }
  return message
}

async function readJson(req: NextRequest): Promise<{ body: unknown } | { error: NextResponse }> {
  try {
    const body = await req.json()
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      return { error: NextResponse.json({ error: 'অনুরোধের গঠন সঠিক নয়।' }, { status: 400 }) }
    }
    return { body }
  } catch {
    return { error: NextResponse.json({ error: 'অনুরোধ পড়া যায়নি।' }, { status: 400 }) }
  }
}

async function audit(
  db: SupabaseClient,
  userId: string,
  me: { name: string },
  action: string,
  entityId: string,
  detail: Record<string, unknown>,
): Promise<string | null> {
  const { error } = await db.from('audit_log').insert({
    actor: userId,
    actor_name: me.name,
    action,
    entity: 'members',
    entity_id: entityId,
    detail,
  })
  return error?.message ?? null
}

async function findDuplicate(
  db: SupabaseClient,
  memberNo: number,
  phone: string,
  excludeId?: string,
) {
  let query = db.from('members').select('id,member_no,phone').or(`member_no.eq.${memberNo},phone.eq.${phone}`)
  if (excludeId) query = query.neq('id', excludeId)
  const { data, error } = await query
  if (error) return { error: error.message, duplicate: null as null | { member_no: number; phone: string | null } }
  const rows = data ?? []
  const duplicate = rows.find((row) => row.member_no === memberNo || row.phone === phone) ?? null
  return { error: null, duplicate }
}

async function setBan(db: SupabaseClient, authId: string | null, banned: boolean) {
  if (!authId) return
  await db.auth.admin.updateUserById(authId, {
    ban_duration: banned ? '876000h' : 'none',
  })
  if (banned) {
    try {
      await db.auth.admin.signOut(authId, 'global')
    } catch {
      // পুরোনো GoTrue সংস্করণে signOut নাও থাকতে পারে
    }
  }
}

export async function POST(req: NextRequest) {
  const g = await guard(req)
  if ('error' in g) return g.error
  const { db, me, userId } = g

  const parsedBody = await readJson(req)
  if ('error' in parsedBody) return parsedBody.error
  const raw = parsedBody.body as Record<string, unknown>
  const parsed = createSchema.safeParse({
    ...raw,
    member_no: Number(raw.member_no),
    rate: Number(raw.rate),
    phone: digits(raw.phone),
    is_admin: raw.is_admin === true,
    active: raw.active === undefined ? true : raw.active === true,
  })
  if (!parsed.success) {
    return NextResponse.json({ error: 'সদস্যের তথ্য সঠিক নয়। সব ঘর যাচাই করুন।' }, { status: 400 })
  }

  const { member_no: memberNo, name, rate, password, is_admin: isAdmin } = parsed.data
  const phone = parsed.data.phone
  const address = parsed.data.address ?? ''
  if (!phoneSchema.safeParse(phone).success) {
    return NextResponse.json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন 01712345678)।' }, { status: 400 })
  }
  const pwIssue = passwordIssue(password)
  if (pwIssue) return NextResponse.json({ error: pwIssue }, { status: 400 })

  const dup = await findDuplicate(db, memberNo, phone)
  if (dup.error) return NextResponse.json({ error: 'ডুপ্লিকেট যাচাই করা যায়নি।' }, { status: 500 })
  if (dup.duplicate) {
    return NextResponse.json(
      {
        error: dup.duplicate.member_no === memberNo
          ? `সদস্য নম্বর ${memberNo} ইতিমধ্যে ব্যবহৃত।`
          : 'এই মোবাইল নম্বরে সদস্য আগেই আছেন।',
      },
      { status: 400 },
    )
  }

  const joinedOn = parsed.data.joined_on ?? dhakaTodayISO()
  const duesStart = monthStart(parsed.data.dues_start_on ?? joinedOn)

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
      joined_on: joinedOn,
      dues_start_on: duesStart,
      must_change_password: true,
    })
    .select()
    .single()

  if (insertError) {
    await db.auth.admin.deleteUser(created.user.id)
    return NextResponse.json({ error: insertError.message }, { status: 400 })
  }

  const auditError = await audit(db, userId, me, 'INSERT', row.id, {
    name, phone, rate, is_admin: isAdmin, joined_on: joinedOn, dues_start_on: duesStart,
  })
  if (auditError) {
    return NextResponse.json({
      member: row,
      warning: 'সদস্য তৈরি হয়েছে, কিন্তু অডিট লগ লেখা যায়নি।',
    })
  }

  return NextResponse.json({ member: row })
}

export async function PATCH(req: NextRequest) {
  const g = await guard(req)
  if ('error' in g) return g.error
  const { db, me, userId } = g

  const parsedBody = await readJson(req)
  if ('error' in parsedBody) return parsedBody.error
  const raw = parsedBody.body as Record<string, unknown>
  const coerced: Record<string, unknown> = { ...raw }
  if (raw.member_no !== undefined) coerced.member_no = Number(raw.member_no)
  if (raw.rate !== undefined) coerced.rate = Number(raw.rate)
  if (raw.phone !== undefined) coerced.phone = digits(raw.phone)
  if (raw.is_admin !== undefined && typeof raw.is_admin !== 'boolean') {
    return NextResponse.json({ error: 'অ্যাডমিন অনুমতির মান সঠিক নয়।' }, { status: 400 })
  }
  if (raw.active !== undefined && typeof raw.active !== 'boolean') {
    return NextResponse.json({ error: 'সক্রিয় অবস্থার মান সঠিক নয়।' }, { status: 400 })
  }

  const parsed = patchSchema.safeParse(coerced)
  if (!parsed.success) {
    return NextResponse.json({ error: 'সদস্যের তথ্য সঠিক নয়। সব ঘর যাচাই করুন।' }, { status: 400 })
  }

  const body = parsed.data
  const { data: current, error: readError } = await db.from('members').select('*').eq('id', body.id).maybeSingle()
  if (readError || !current) {
    return NextResponse.json({ error: 'সদস্য পাওয়া যায়নি।' }, { status: 404 })
  }
  if (body.updated_at && current.updated_at && body.updated_at !== current.updated_at) {
    return NextResponse.json({ error: 'এই রেকর্ড অন্য কেউ ইতিমধ্যে বদলেছেন। পাতা হালনাগাদ করে আবার চেষ্টা করুন।' }, { status: 409 })
  }

  const next = {
    member_no: body.member_no ?? current.member_no,
    name: body.name ?? current.name,
    phone: body.phone !== undefined ? body.phone : current.phone,
    rate: body.rate ?? Number(current.rate),
    is_admin: body.is_admin ?? current.is_admin,
    active: body.active ?? current.active,
    address: body.address !== undefined ? body.address : current.address,
    joined_on: body.joined_on ?? current.joined_on,
    dues_start_on: body.dues_start_on ? monthStart(body.dues_start_on) : current.dues_start_on,
  }

  if (body.phone !== undefined && !phoneSchema.safeParse(next.phone).success) {
    return NextResponse.json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।' }, { status: 400 })
  }
  if (body.password) {
    const pwIssue = passwordIssue(body.password)
    if (pwIssue) return NextResponse.json({ error: pwIssue }, { status: 400 })
  }
  if (me.id === body.id && body.is_admin === false) {
    return NextResponse.json({ error: 'নিজের অ্যাডমিন অনুমতি সরানো যাবে না।' }, { status: 400 })
  }
  if (me.id === body.id && body.active === false) {
    return NextResponse.json({ error: 'নিজেকে নিষ্ক্রিয় করা যাবে না।' }, { status: 400 })
  }

  if (body.phone !== undefined && next.phone !== current.phone) {
    const { data: phoneTaken, error: phoneError } = await db
      .from('members')
      .select('id')
      .eq('phone', next.phone)
      .neq('id', body.id)
      .maybeSingle()
    if (phoneError) return NextResponse.json({ error: 'মোবাইল নম্বর যাচাই করা যায়নি।' }, { status: 500 })
    if (phoneTaken) {
      return NextResponse.json({ error: 'এই মোবাইল নম্বরে অন্য সদস্য আছেন।' }, { status: 400 })
    }
  }

  if (next.member_no !== current.member_no) {
    const { data: noTaken, error: noError } = await db
      .from('members')
      .select('id')
      .eq('member_no', next.member_no)
      .neq('id', body.id)
      .maybeSingle()
    if (noError) return NextResponse.json({ error: 'সদস্য নম্বর যাচাই করা যায়নি।' }, { status: 500 })
    if (noTaken) {
      return NextResponse.json({ error: `সদস্য নম্বর ${next.member_no} ইতিমধ্যে ব্যবহৃত।` }, { status: 400 })
    }
  }

  let authId: string | null = current.auth_id
  let createdAuthId: string | null = null
  const previousEmail = current.phone ? authEmail(current.phone) : null
  let emailChanged = false
  let passwordChanged = false

  if (!authId && body.password) {
    if (!phoneSchema.safeParse(next.phone).success) {
      return NextResponse.json(
        { error: 'লগইন অ্যাকাউন্ট তৈরির আগে সঠিক মোবাইল নম্বর দিন।' },
        { status: 400 },
      )
    }
    const { data: created, error: createError } = await db.auth.admin.createUser({
      email: authEmail(next.phone as string),
      password: body.password,
      email_confirm: true,
    })
    if (createError || !created.user) {
      return NextResponse.json(
        { error: friendlyAuthError(createError?.message ?? 'লগইন অ্যাকাউন্ট তৈরি হয়নি।') },
        { status: 400 },
      )
    }
    authId = created.user.id
    createdAuthId = created.user.id
    passwordChanged = true
  } else if (authId) {
    const changes: { password?: string; email?: string; email_confirm?: boolean } = {}
    if (body.password) {
      changes.password = body.password
      passwordChanged = true
    }
    if (body.phone !== undefined && next.phone !== current.phone && next.phone) {
      changes.email = authEmail(next.phone)
      changes.email_confirm = true
      emailChanged = true
    }
    if (Object.keys(changes).length > 0) {
      const { error: updateError } = await db.auth.admin.updateUserById(authId, changes)
      if (updateError) {
        return NextResponse.json({ error: friendlyAuthError(updateError.message) }, { status: 400 })
      }
    }
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (body.member_no !== undefined) patch.member_no = next.member_no
  if (body.name !== undefined) patch.name = next.name
  if (body.phone !== undefined) patch.phone = next.phone || null
  if (body.rate !== undefined) patch.rate = next.rate
  if (body.is_admin !== undefined) patch.is_admin = next.is_admin
  if (body.active !== undefined) patch.active = next.active
  if (body.address !== undefined) patch.address = next.address || null
  if (body.joined_on !== undefined) patch.joined_on = next.joined_on
  if (body.dues_start_on !== undefined) patch.dues_start_on = next.dues_start_on
  if (createdAuthId) patch.auth_id = createdAuthId
  if (passwordChanged) patch.must_change_password = true

  const { data: row, error: updateError2 } = await db
    .from('members')
    .update(patch)
    .eq('id', body.id)
    .select()
    .single()

  if (updateError2) {
    if (createdAuthId) await db.auth.admin.deleteUser(createdAuthId)
    if (emailChanged && authId && previousEmail) {
      await db.auth.admin.updateUserById(authId, { email: previousEmail, email_confirm: true })
    }
    const partial = passwordChanged && !createdAuthId
      ? ' সদস্যের তথ্য বদলায়নি, কিন্তু পাসওয়ার্ড ইতিমধ্যে বদলে গেছে — সদস্যকে নতুন পাসওয়ার্ড জানান অথবা আবার রিসেট করুন।'
      : ''
    return NextResponse.json({ error: updateError2.message + partial }, { status: 400 })
  }

  if (body.active === false) await setBan(db, authId, true)
  if (body.active === true) await setBan(db, authId, false)

  const auditError = await audit(db, userId, me, 'UPDATE', body.id, {
    ...patch,
    password_changed: passwordChanged,
  })

  return NextResponse.json({
    member: row,
    warning: auditError ? 'তথ্য সংরক্ষণ হয়েছে, কিন্তু অডিট লগ লেখা যায়নি।' : undefined,
  })
}

import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

async function adminGuard(req: NextRequest): Promise<
  | { error: NextResponse }
  | { db: SupabaseClient; userDb: SupabaseClient }
> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon || !service) {
    return { error: NextResponse.json({ error: 'সার্ভার কনফিগার করা হয়নি।' }, { status: 500 }) }
  }
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return { error: NextResponse.json({ error: 'লগইন প্রয়োজন।' }, { status: 401 }) }

  const userDb = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData } = await userDb.auth.getUser(token)
  if (!userData.user) {
    return { error: NextResponse.json({ error: 'সেশন বৈধ নয়।' }, { status: 401 }) }
  }

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: me } = await db
    .from('members')
    .select('is_admin,active,login_status,member_no')
    .eq('auth_id', userData.user.id)
    .maybeSingle()
  if (!me?.is_admin || !me.active || me.login_status !== 'approved' || me.member_no !== 0) {
    return { error: NextResponse.json({ error: 'এই কাজের অনুমতি নেই।' }, { status: 403 }) }
  }
  return { db, userDb }
}

export async function POST(req: NextRequest) {
  const g = await adminGuard(req)
  if ('error' in g) return g.error

  let body: { member_id?: string; approve?: boolean; unlink?: boolean }
  try {
    body = (await req.json()) as { member_id?: string; approve?: boolean; unlink?: boolean }
  } catch {
    return NextResponse.json({ error: 'অনুরোধ পড়া যায়নি।' }, { status: 400 })
  }
  if (!body.member_id) {
    return NextResponse.json({ error: 'সদস্য নির্বাচন করুন।' }, { status: 400 })
  }

  if (body.unlink) {
    const { data: current } = await g.db.from('members').select('auth_id,member_no').eq('id', body.member_id).maybeSingle()
    if (!current) return NextResponse.json({ error: 'সদস্য পাওয়া যায়নি।' }, { status: 404 })
    if (current.member_no === 0) {
      return NextResponse.json({ error: 'অ্যাডমিনের লগইন খোলা যাবে না।' }, { status: 400 })
    }
    const { error } = await g.db
      .from('members')
      .update({
        auth_id: null,
        login_status: 'none',
        login_requested_at: null,
        must_change_password: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', body.member_id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    if (current.auth_id) await g.db.auth.admin.deleteUser(current.auth_id)
    return NextResponse.json({ ok: true })
  }

  const { data: pending } = await g.db
    .from('members')
    .select('id,auth_id,login_status')
    .eq('id', body.member_id)
    .maybeSingle()
  if (!pending || pending.login_status !== 'pending') {
    return NextResponse.json({ error: 'এই সাইন আপ পর্যালোচনার অপেক্ষায় নেই।' }, { status: 400 })
  }

  if (body.approve) {
    const { error } = await g.db
      .from('members')
      .update({ login_status: 'approved', updated_at: new Date().toISOString() })
      .eq('id', body.member_id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  }

  const authId = pending.auth_id
  const { error } = await g.db
    .from('members')
    .update({
      login_status: 'rejected',
      auth_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', body.member_id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  if (authId) await g.db.auth.admin.deleteUser(authId)
  return NextResponse.json({ ok: true })
}

'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth-provider'
import { BusyLabel } from '@/components/brand-loader'
import { OpinionForm } from '@/components/opinion-form'
import { AssociationOverview } from '@/components/association-overview'
import {
  Badge, Card, Empty, Field, Loading, Notice, Progress, Stat, Table,
} from '@/components/ui'
import { supabase, supabaseReady } from '@/lib/supabase'
import { periodFromKey, summarize } from '@/lib/finance'
import { INVESTMENT_STATUS, OPINION_STATUS } from '@/lib/labels'
import { bn, dateLabel, monthLabel, num, timeLabel, timestampDateLabel, tk, todayISO } from '@/lib/format'
import { MIN_PASSWORD_LENGTH } from '@/lib/constants'
import { passwordIssue } from '@/lib/password'
import { fetchAllRows } from '@/lib/pagination'
import { CircleAlert, CircleCheck, PiggyBank, Star } from 'lucide-react'
import { Icon } from '@/components/icon'
import type { Announcement, Deposit, Installment, Investment, Message, Opinion } from '@/lib/types'

type DashboardData = {
  deposits: Deposit[]
  messages: Message[]
  notices: Announcement[]
  investments: Investment[]
  installments: Installment[]
  opinions: Opinion[]
  total: number
}

type DashboardTab = 'dashboard' | 'association' | 'opinion' | 'password' | 'messages' | 'notices' | 'investment' | 'opinion-replies'

export default function DashboardPage() {
  const { ready, session, member, memberLoading, signOut, reloadMember } = useAuth()
  const router = useRouter()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [note, setNote] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [showApply, setShowApply] = useState(false)
  const [activeTab, setActiveTab] = useState<DashboardTab>('dashboard')

  const load = useCallback(async (background = false) => {
    if (!member) return
    if (!background) setLoading(true)
    const db = supabase()
    const [dep, msg, ann, inv, ops, tot] = await Promise.all([
      fetchAllRows<Deposit>(db, 'deposits', {
        eq: { member_id: member.id },
        orders: [{ column: 'period', ascending: false }, { column: 'id', ascending: false }],
      }),
      db.from('messages').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).limit(30),
      db.from('announcements').select('*').eq('published', true).order('created_at', { ascending: false }).limit(5),
      fetchAllRows<Investment>(db, 'investments', {
        eq: { member_id: member.id },
        orders: [{ column: 'created_at', ascending: false }, { column: 'id', ascending: false }],
      }),
      db.from('opinions').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).limit(20),
      db.rpc('association_total'),
    ])
    const investmentIds = inv.data.map((row) => row.id)
    const ins = await fetchAllRows<Installment>(db, 'installments', {
      inFilter: { column: 'investment_id', values: investmentIds },
      orders: [{ column: 'due_on' }, { column: 'id' }],
    })
    const firstError = dep.error || msg.error || ann.error || inv.error || ins.error || ops.error || tot.error
    if (firstError) {
      setError(firstError.message)
      setLoading(false)
      return
    }
    setError('')
    setData({
      deposits: dep.data,
      messages: (msg.data ?? []) as Message[],
      notices: (ann.data ?? []) as Announcement[],
      investments: inv.data,
      installments: ins.data,
      opinions: (ops.data ?? []) as Opinion[],
      total: Number(tot.data ?? 0),
    })
    setLoading(false)
  }, [member])

  useEffect(() => {
    if (!ready) return
    if (!session) {
      router.replace('/login')
      return
    }
    if (member && (member.login_status !== 'approved' || !member.active)) {
      router.replace('/pending')
      return
    }
    if (member) void load()
  }, [ready, session, member, router, load])

  const dues = useMemo(
    () => (member && data ? summarize(member, data.deposits) : null),
    [member, data],
  )

  async function applyInvestment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!member) return
    const form = event.currentTarget
    const formData = new FormData(form)
    const amount = Number(formData.get('amount'))
    if (!Number.isFinite(amount) || amount <= 0) {
      setNote({ tone: 'error', text: 'সঠিক টাকার পরিমাণ লিখুন।' })
      return
    }
    setBusy(true)
    const { error: insertError } = await supabase().rpc('request_investment', {
      p_amount: amount,
      p_purpose: String(formData.get('purpose') || '').trim() || null,
    })
    setBusy(false)
    if (insertError) {
      setNote({ tone: 'error', text: 'আবেদন জমা হয়নি: ' + insertError.message })
      return
    }
    form.reset()
    setShowApply(false)
    setNote({ tone: 'success', text: 'বিনিয়োগের আবেদন জমা হয়েছে। অ্যাডমিন অনুমোদন করলে এখানে দেখা যাবে।' })
    await load()
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const current = String(formData.get('current') || '')
    const pw = String(formData.get('password') || '')
    const confirm = String(formData.get('confirm') || '')
    const issue = passwordIssue(pw)
    if (issue) {
      setNote({ tone: 'error', text: issue })
      return
    }
    if (pw !== confirm) {
      setNote({ tone: 'error', text: 'দুইবার লেখা পাসওয়ার্ড মেলেনি।' })
      return
    }
    if (!session?.user.email) {
      setNote({ tone: 'error', text: 'সেশন বৈধ নয়, আবার লগইন করুন।' })
      return
    }
    setBusy(true)
    const { error: reauthError } = await supabase().auth.signInWithPassword({
      email: session.user.email,
      password: current,
    })
    if (reauthError) {
      setBusy(false)
      setNote({ tone: 'error', text: 'বর্তমান পাসওয়ার্ড মেলেনি।' })
      return
    }
    const { error: updateError } = await supabase().auth.updateUser({ password: pw })
    if (updateError) {
      setBusy(false)
      setNote({ tone: 'error', text: 'পাসওয়ার্ড বদলানো যায়নি: ' + updateError.message })
      return
    }
    await supabase().rpc('clear_must_change_password')
    setBusy(false)
    form.reset()
    await reloadMember()
    setNote({ tone: 'success', text: 'পাসওয়ার্ড সফলভাবে বদলানো হয়েছে।' })
  }

  if (!ready || (session && memberLoading && !member)) {
    return <Loading label="সদস্য প্যানেল প্রস্তুত হচ্ছে…" />
  }

  if (!supabaseReady) {
    return (
      <Notice tone="warn" title="ডেটাবেজ সংযুক্ত নয়">
        `.env.local` ফাইলে `NEXT_PUBLIC_SUPABASE_URL` ও `NEXT_PUBLIC_SUPABASE_ANON_KEY` যোগ করে
        সাইটটি চালু করুন।
      </Notice>
    )
  }

  if (!session) return <Loading label="লগইনে পাঠানো হচ্ছে…" />

  if (!member) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h1 className="auth-title">সদস্য রেকর্ড পাওয়া যায়নি</h1>
          <p className="auth-sub">
            আপনার লগইন অ্যাকাউন্টের সঙ্গে কোনো সদস্য রেকর্ড যুক্ত নেই। সমিতির অ্যাডমিনের সঙ্গে
            যোগাযোগ করুন।
          </p>
          <div className="actions">
            <Link href="/contact" className="btn btn-outline">যোগাযোগ</Link>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                await signOut()
                router.push('/')
              }}
            >
              লগআউট
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <Notice tone="error" title="তথ্য আনা যায়নি">
        {error}
        <div style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}>
            আবার চেষ্টা করুন
          </button>
        </div>
      </Notice>
    )
  }

  if ((loading && !data) || !data || !dues) return <Loading label="আপনার হিসাব আনা হচ্ছে…" />

  if (member.must_change_password) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h1 className="auth-title">পাসওয়ার্ড বদলান</h1>
          <p className="auth-sub">
            অ্যাডমিন আপনার পাসওয়ার্ড সেট করেছেন। নিরাপত্তার জন্য এখনই নিজের পাসওয়ার্ড দিন।
          </p>
          {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}
          <form className="form" onSubmit={changePassword}>
            <Field label="বর্তমান পাসওয়ার্ড" required>
              <input name="current" type="password" autoComplete="current-password" required />
            </Field>
            <Field label="নতুন পাসওয়ার্ড" required hint={`অন্তত ${MIN_PASSWORD_LENGTH} অক্ষর, অক্ষর ও সংখ্যাসহ`}>
              <input name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
            </Field>
            <Field label="আবার লিখুন" required>
              <input name="confirm" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
            </Field>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              <BusyLabel busy={busy} idle="পাসওয়ার্ড বদলান" pending="সংরক্ষণ হচ্ছে…" />
            </button>
          </form>
        </div>
      </div>
    )
  }

  const dueKeysTotal = dues.paidCount + dues.unpaidKeys.length
  const year = todayISO().slice(0, 4)
  const monthlyDeposits = data.deposits.filter((d) => d.kind === 'monthly')

  return (
    <div className="dash-wrap">
      <div className="dash-head">
        <div>
          <h1 className="dash-title">সদস্য প্যানেল</h1>
          <p className="dash-sub">
            স্বাগতম, {member.name} · সদস্য নং {bn(member.member_no)}
          </p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void reloadMember()}>
            হালনাগাদ করুন
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              await signOut()
              router.push('/')
            }}
          >
            লগআউট
          </button>
        </div>
      </div>

      {note && <Notice tone={note.tone === 'success' ? 'success' : note.tone === 'error' ? 'error' : 'info'}>{note.text}</Notice>}

      <div className="grid-4">
        <Stat label="মোট জমা" value={tk(dues.total)} hint={`${num(data.deposits.filter((d) => !d.reversed_at).length)}টি জমা`} tone="green" icon={<Icon icon={PiggyBank} />} />
        <Stat label="মাসিক বকেয়া" value={tk(dues.due)} hint={dues.unpaidKeys.length ? `${num(dues.unpaidKeys.length)} মাস বাকি` : 'কোনো বকেয়া নেই'} tone={dues.due ? 'red' : 'green'} icon={<Icon icon={dues.due ? CircleAlert : CircleCheck} />} />
        <Stat label="পরিশোধিত মাস" value={`${num(dues.paidCount)} / ${num(dueKeysTotal)}`} hint={`${monthLabel(member.dues_start_on || '2026-01-01')} থেকে`} tone="blue" icon={<Icon icon={CircleCheck} />} />
        <Stat
          label={`বার্ষিক এককালীন (${bn(year)})`}
          value={dues.annualPaid ? 'পরিশোধিত' : tk(dues.annualAmount)}
          hint={dues.annualPaid ? 'এই বছরের জমা সম্পন্ন' : 'শেষ দিন ৩১ ডিসেম্বর'}
          tone={dues.annualPaid ? 'green' : 'amber'}
          icon={<Icon icon={Star} />}
        />
      </div>

      <div className="tabs" role="tablist" aria-label="সদস্য প্যানেল বিভাগ">
        <button type="button" role="tab" aria-selected={activeTab === 'dashboard'} className={activeTab === 'dashboard' ? 'tab active' : 'tab'} onClick={() => setActiveTab('dashboard')}>
          ড্যাশবোর্ড
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'association'} className={activeTab === 'association' ? 'tab active' : 'tab'} onClick={() => setActiveTab('association')}>
          সমিতির তথ্য
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'opinion'} className={activeTab === 'opinion' ? 'tab active' : 'tab'} onClick={() => setActiveTab('opinion')}>
          মতামত বা প্রশ্ন পাঠান
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'password'} className={activeTab === 'password' ? 'tab active' : 'tab'} onClick={() => setActiveTab('password')}>
          পাসওয়ার্ড পরিবর্তন
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'messages'} className={activeTab === 'messages' ? 'tab active' : 'tab'} onClick={() => setActiveTab('messages')}>
          বার্তা
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'notices'} className={activeTab === 'notices' ? 'tab active' : 'tab'} onClick={() => setActiveTab('notices')}>
          ঘোষণা ও নোটিশ
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'investment'} className={activeTab === 'investment' ? 'tab active' : 'tab'} onClick={() => setActiveTab('investment')}>
          বিনিয়োগ ও কিস্তি
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'opinion-replies'} className={activeTab === 'opinion-replies' ? 'tab active' : 'tab'} onClick={() => setActiveTab('opinion-replies')}>
          আমার মতামত ও উত্তর
        </button>
      </div>

      {activeTab === 'association' && <AssociationOverview />}

      {activeTab === 'opinion' && (
        <Card title="মতামত বা প্রশ্ন পাঠান" subtitle="আপনার বার্তা অ্যাডমিনের কাছে যাবে">
          <OpinionForm member={member} onSent={() => void load()} />
        </Card>
      )}

      {activeTab === 'password' && (
        <Card title="পাসওয়ার্ড পরিবর্তন" subtitle="নিরাপত্তার জন্য নিয়মিত পাসওয়ার্ড বদলান">
          <form className="form" onSubmit={changePassword}>
            <div className="form-grid">
              <Field label="বর্তমান পাসওয়ার্ড" required>
                <input name="current" type="password" autoComplete="current-password" required />
              </Field>
              <Field label="নতুন পাসওয়ার্ড" required hint={`অন্তত ${MIN_PASSWORD_LENGTH} অক্ষর, অক্ষর ও সংখ্যাসহ`}>
                <input name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
              </Field>
              <Field label="আবার লিখুন" required>
                <input name="confirm" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
              </Field>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <BusyLabel busy={busy} idle="পাসওয়ার্ড বদলান" pending="সংরক্ষণ হচ্ছে…" />
              </button>
            </div>
          </form>
        </Card>
      )}

      {activeTab === 'messages' && (
        <Card title="বার্তা" subtitle="সমিতির পাঠানো ব্যক্তিগত বার্তা">
          {data.messages.length === 0 ? (
            <Empty>এখনো কোনো বার্তা নেই।</Empty>
          ) : (
            <div className="list">
              {data.messages.map((m) => (
                <div className="list-item" key={m.id}>
                  <p className="list-text" style={{ color: 'var(--ink)', marginTop: 0 }}>{m.body}</p>
                  <span className="small muted" style={{ whiteSpace: 'nowrap' }}>{timeLabel(m.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'notices' && (
        <Card title="ঘোষণা ও নোটিশ" subtitle="সমিতির সাম্প্রতিক ঘোষণা">
          {data.notices.length === 0 ? (
            <Empty>এখনো কোনো ঘোষণা নেই।</Empty>
          ) : (
            <div className="list">
              {data.notices.map((n) => (
                <div className="list-item" key={n.id}>
                  <div>
                    <div className="list-title">{n.title}</div>
                    <p className="list-text" style={{ whiteSpace: 'pre-line' }}>{n.body}</p>
                  </div>
                  <span className="small muted" style={{ whiteSpace: 'nowrap' }}>{timestampDateLabel(n.created_at)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="actions" style={{ marginTop: 14 }}>
            <Link href="/notices" className="btn btn-outline btn-sm">সব ঘোষণা</Link>
          </div>
        </Card>
      )}

      {activeTab === 'investment' && (
        <Card
          title="বিনিয়োগ ও কিস্তি"
          subtitle="আপনার বিনিয়োগ আবেদন, অনুমোদন ও কিস্তির অবস্থা"
          action={
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowApply((v) => !v)}>
              {showApply ? 'ফর্ম বন্ধ করুন' : 'নতুন আবেদন'}
            </button>
          }
        >
          {showApply && (
            <form className="form" onSubmit={applyInvestment} style={{ marginBottom: 18 }}>
              <div className="form-grid">
                <Field label="টাকার পরিমাণ" required>
                  <input name="amount" type="number" min={1} step={100} placeholder="যেমন: ২০০০০" required />
                </Field>
                <Field label="উদ্দেশ্য" hint="কী কাজে বিনিয়োগ চান">
                  <input name="purpose" maxLength={200} placeholder="যেমন: ব্যবসার পুঁজি" />
                </Field>
              </div>
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <BusyLabel busy={busy} idle="আবেদন জমা দিন" pending="পাঠানো হচ্ছে…" />
                </button>
                <span className="small muted">অ্যাডমিন অনুমোদনের পর কিস্তি নির্ধারণ করা হবে।</span>
              </div>
            </form>
          )}

          {data.investments.length === 0 ? (
            <Empty>এখনো কোনো বিনিয়োগ আবেদন নেই।</Empty>
          ) : (
            <div className="stack">
              {data.investments.map((inv) => {
                const status = INVESTMENT_STATUS[inv.status]
                const installments = data.installments.filter((i) => i.investment_id === inv.id)
                const paidAmount = installments.filter((i) => i.paid_on).reduce((s, i) => s + Number(i.amount), 0)
                return (
                  <div key={inv.id} className="detail-box">
                    <div className="row" style={{ alignItems: 'flex-start' }}>
                      <div>
                        <strong style={{ color: 'var(--navy)', fontSize: 17 }}>{tk(inv.amount)}</strong>
                        <p className="small muted" style={{ marginTop: 2 }}>
                          {inv.purpose || 'উদ্দেশ্য উল্লেখ নেই'} · আবেদন {dateLabel(inv.requested_on)}
                        </p>
                      </div>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    {inv.note && <p className="small" style={{ marginTop: 8 }}>অ্যাডমিন নোট: {inv.note}</p>}
                    {installments.length > 0 && (
                      <>
                        <div className="row small" style={{ marginTop: 12 }}>
                          <span className="muted">কিস্তি পরিশোধ: {tk(paidAmount)} / {tk(installments.reduce((s, i) => s + Number(i.amount), 0))}</span>
                        </div>
                        <div className="table-wrap" style={{ marginTop: 8 }}>
                          <table className="table" style={{ minWidth: 420 }}>
                            <thead>
                              <tr>
                                <th>কিস্তির তারিখ</th>
                                <th>টাকা</th>
                                <th>অবস্থা</th>
                              </tr>
                            </thead>
                            <tbody>
                              {installments.map((i) => (
                                <tr key={i.id}>
                                  <td>{dateLabel(i.due_on)}</td>
                                  <td className="num">{tk(i.amount)}</td>
                                  <td>
                                    {i.paid_on ? (
                                      <Badge tone="green">পরিশোধিত · {dateLabel(i.paid_on)}</Badge>
                                    ) : (
                                      <Badge tone="amber">বাকি</Badge>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'opinion-replies' && (
        <Card
          title="আমার মতামত ও উত্তর"
          subtitle="আপনার পাঠানো বার্তা এবং অ্যাডমিনের উত্তর"
        >
          {data.opinions.length === 0 ? (
            <Empty>এখনো কোনো মতামত পাঠানো হয়নি।</Empty>
          ) : (
            <div className="stack">
              {data.opinions.map((o) => {
                const status = OPINION_STATUS[o.status]
                return (
                  <div className="detail-box" key={o.id}>
                    <div className="row" style={{ alignItems: 'flex-start' }}>
                      <div>
                        <strong>{o.subject || 'সাধারণ মতামত'}</strong>
                        <p className="small muted" style={{ marginTop: 2 }}>{timeLabel(o.created_at)}</p>
                      </div>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <p className="small" style={{ marginTop: 8, whiteSpace: 'pre-line', color: 'var(--ink)' }}>{o.body}</p>
                    {o.reply ? (
                      <div className="notice notice-success" style={{ marginTop: 10 }}>
                        <strong className="notice-title">অ্যাডমিনের উত্তর {o.replied_at ? `(${timestampDateLabel(o.replied_at)})` : ''}</strong>
                        {o.reply}
                      </div>
                    ) : (
                      <p className="small muted" style={{ marginTop: 8 }}>এখনো উত্তর দেওয়া হয়নি।</p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {activeTab === 'dashboard' && (
        <div className="panel-grid">
        <div className="stack">
          <Card
            title="বকেয়ার অবস্থা"
            subtitle={`${num(dues.paidCount)} / ${num(dueKeysTotal)} মাস পরিশোধিত`}
            action={<Badge tone={dues.due ? 'amber' : 'green'}>{dues.due ? 'বকেয়া আছে' : 'হালনাগাদ'}</Badge>}
          >
            <Progress value={dues.paidCount} max={dueKeysTotal} tone={dues.due ? 'amber' : 'green'} />
            {dues.unpaidKeys.length > 0 ? (
              <>
                <p className="small muted" style={{ marginTop: 14 }}>যে মাসগুলোর জমা বাকি:</p>
                <div className="chips" style={{ marginTop: 7 }}>
                  {dues.unpaidKeys.map((key) => (
                    <span className="chip" key={key}>{monthLabel(periodFromKey(key))}</span>
                  ))}
                </div>
                <div className="row" style={{ marginTop: 16 }}>
                  <span className="small muted">মোট বকেয়া ({num(dues.unpaidKeys.length)} মাস × {tk(member.rate)})</span>
                  <strong style={{ color: 'var(--red)', fontSize: 20 }}>{tk(dues.due)}</strong>
                </div>
              </>
            ) : (
              <Notice tone="success" title="সব জমা হালনাগাদ">
                {monthLabel(member.dues_start_on || '2026-01-01')} থেকে এ পর্যন্ত নির্ধারিত সব মাসিক জমা পরিশোধিত হয়েছে।
              </Notice>
            )}
          </Card>

          <Card
            title="আমার জমার ইতিহাস"
            subtitle={`${num(monthlyDeposits.length)} মাসিক ও ${num(data.deposits.filter((d) => d.kind === 'annual').length)} বার্ষিক জমা`}
          >
            {data.deposits.length === 0 ? (
              <Empty>এখনো কোনো জমা নেই।</Empty>
            ) : (
              <Table head={['সময়কাল', 'জমার তারিখ', 'মাধ্যম', 'টাকা', 'অবস্থা']} minWidth={620}>
                {data.deposits.map((d) => (
                  <tr key={d.id} className={d.reversed_at ? 'is-muted' : undefined}>
                    <td>{d.kind === 'annual' ? `বার্ষিক ${bn(d.period.slice(0, 4))}` : monthLabel(d.period)}</td>
                    <td>{d.received_on ? dateLabel(d.received_on) : '—'}</td>
                    <td>{d.method || '—'}</td>
                    <td className="num right">{tk(d.amount)}</td>
                    <td>
                      {d.reversed_at ? (
                        <Badge tone="red">বাতিল</Badge>
                      ) : (
                        <Badge tone="green">পরিশোধিত</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
            <p className="table-note">
              জমা শুধু অ্যাডমিন যুক্ত করতে পারেন এবং কোনো জমা মোছা যায় না — বাতিল হলে তা ইতিহাসে থাকা থাকে।
            </p>
          </Card>
        </div>

        <div className="stack">
          <Card title="সদস্য তথ্য">
            <dl className="kv">
              <dt>সদস্য নং</dt>
              <dd>{bn(member.member_no)}</dd>
              <dt>নাম</dt>
              <dd>{member.name}</dd>
              <dt>মোবাইল</dt>
              <dd>{member.phone || '—'}</dd>
              <dt>মাসিক হার</dt>
              <dd>{tk(member.rate)}</dd>
              <dt>সদস্যপদ</dt>
              <dd>{dateLabel(member.joined_on)} থেকে</dd>
              <dt>বকেয়া গণনা</dt>
              <dd>{monthLabel(member.dues_start_on || member.joined_on)} থেকে</dd>
              <dt>ভূমিকা</dt>
              <dd>{member.is_admin ? 'অ্যাডমিন' : 'সদস্য'}</dd>
            </dl>
          </Card>

          <Card title="সমিতির মোট সঞ্চয়">
            <strong style={{ fontSize: 26, color: 'var(--navy)' }}>{tk(data.total)}</strong>
            <p className="small muted" style={{ marginTop: 4 }}>
              সমিতির সব সদস্যের সক্রিয় জমার যোগফল
            </p>
            <div className="divider" style={{ margin: '14px 0' }} />
            <div className="row small">
              <span className="muted">আপনার অংশ</span>
              <b>{data.total > 0 ? bn(Math.round((dues.total / data.total) * 100)) + '%' : '—'}</b>
            </div>
          </Card>

          <Card title={`বার্ষিক এককালীন (${bn(year)})`} action={<Badge tone={dues.annualPaid ? 'green' : 'amber'}>{dues.annualPaid ? 'পরিশোধিত' : 'বাকি'}</Badge>}>
            <div className="row">
              <span className="small muted">নির্ধারিত ({tk(member.rate)} × {bn(5)})</span>
              <strong>{tk(dues.annualAmount)}</strong>
            </div>
            <p className="small muted" style={{ marginTop: 10, lineHeight: 1.7 }}>
              {dues.annualPaid
                ? 'এই বছরের এককালীন জমা সম্পন্ন হয়েছে। ধন্যবাদ।'
                : 'প্রতি বছর ৩১ ডিসেম্বরের মধ্যে এককালীন জমা সম্পন্ন করতে হবে।'}
            </p>
          </Card>
        </div>
        </div>
      )}

      <p className="small muted">
        জমার তথ্য নিয়ে প্রশ্ন থাকলে অ্যাডমিনের সঙ্গে যোগাযোগ করুন। সব জমা-সংক্রান্ত এন্ট্রি
        অডিট লগে সংরক্ষিত থাকে।
      </p>
    </div>
  )
}

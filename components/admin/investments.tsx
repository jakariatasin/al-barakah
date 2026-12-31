'use client'

import { useMemo, useRef, useState } from 'react'
import { BusyLabel } from '@/components/brand-loader'
import { Badge, Card, Empty, Field, Notice, Stat, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { memberName } from '@/lib/admin-data'
import { investmentSummary } from '@/lib/finance'
import { installmentPlan } from '@/lib/investment-plan'
import { INVESTMENT_STATUS } from '@/lib/labels'
import { bn, dateLabel, num, tk, todayISO } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { Investment } from '@/lib/types'

export function InvestmentsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [memberQuery, setMemberQuery] = useState('')
  const [memberId, setMemberId] = useState('')
  const [planOn, setPlanOn] = useState(false)
  const entryKey = useRef<string | null>(null)

  const pending = data.investments.filter((i) => i.status === 'pending')
  const approved = data.investments.filter((i) => i.status === 'approved')
  const others = data.investments.filter((i) => i.status === 'rejected' || i.status === 'closed')
  const activeMembers = useMemo(() => data.members.filter((m) => m.active), [data.members])
  const visibleMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase()
    return activeMembers.filter((m) => {
      if (m.id === memberId) return true
      if (!q) return true
      return m.name.toLowerCase().includes(q) || String(m.member_no).includes(q) || (m.phone ?? '').includes(q)
    })
  }, [activeMembers, memberId, memberQuery])

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, success: string) {
    setBusy(true)
    setNote(null)
    const { error } = await action()
    setBusy(false)
    if (error) {
      setNote({ tone: 'error', text: error.message })
      return false
    }
    setNote({ tone: 'success', text: success })
    await reload()
    return true
  }

  function decide(inv: Investment, approve: boolean) {
    const verb = approve ? 'অনুমোদন' : 'বাতিল'
    if (!window.confirm(`${memberName(data, inv.member_id)} — ${tk(inv.amount)} বিনিয়োগের আবেদন ${verb} করবেন?`)) return
    void run(
      () => supabase().rpc('decide_investment', { p_id: inv.id, p_approve: approve }),
      `আবেদন ${verb} করা হয়েছে এবং সদস্যকে বার্তা পাঠানো হয়েছে।`,
    )
  }

  async function addInstallment(event: React.FormEvent<HTMLFormElement>, inv: Investment) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const amount = Number(formData.get('amount'))
    const dueOn = String(formData.get('due_on') || '')
    if (!Number.isFinite(amount) || amount <= 0) {
      setNote({ tone: 'error', text: 'কিস্তির সঠিক টাকা লিখুন।' })
      return
    }
    if (!dueOn) {
      setNote({ tone: 'error', text: 'কিস্তির তারিখ দিন।' })
      return
    }
    const ok = await run(
      () => supabase().rpc('add_installment', { p_investment: inv.id, p_amount: amount, p_due_on: dueOn }),
      'কিস্তি যোগ হয়েছে।',
    )
    if (ok) form.reset()
  }

  async function markPaid(id: number) {
    await run(
      () => supabase().rpc('mark_installment_paid', { p_id: id, p_method: 'নগদ' }),
      'কিস্তি পরিশোধ হিসেবে চিহ্নিত হয়েছে।',
    )
  }

  async function cancelInstallment(id: number) {
    const reason = window.prompt('এই কিস্তি বাতিল করবেন? রেকর্ড মুছে যাবে না।\n\nকারণ (ঐচ্ছিক):', '')
    if (reason === null) return
    await run(
      () => supabase().rpc('cancel_installment', { p_id: id, p_reason: reason }),
      'কিস্তি বাতিল করা হয়েছে।',
    )
  }

  async function closeInvestment(inv: Investment) {
    if (!window.confirm(`${memberName(data, inv.member_id)} — বিনিয়োগটি সম্পন্ন হিসেবে চিহ্নিত করবেন?`)) return
    await run(() => supabase().rpc('close_investment', { p_id: inv.id }), 'বিনিয়োগ সম্পন্ন হয়েছে।')
  }

  async function recordInvestment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const member = data.members.find((m) => m.id === memberId)
    const amount = Number(formData.get('amount'))
    const purpose = String(formData.get('purpose') || '').trim()
    const investOn = String(formData.get('date') || todayISO())
    const noteText = String(formData.get('note') || '').trim()
    const count = planOn ? Number(formData.get('installment_count')) : null
    const firstDue = planOn ? String(formData.get('first_due_on') || '') : ''

    if (!member || !member.active) {
      setNote({ tone: 'error', text: 'সক্রিয় সদস্য নির্বাচন করুন।' })
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setNote({ tone: 'error', text: 'সঠিক টাকার পরিমাণ লিখুন।' })
      return
    }
    if (!purpose) {
      setNote({ tone: 'error', text: 'উদ্দেশ্য বা বিবরণ লিখুন।' })
      return
    }
    if (planOn && (!Number.isInteger(count) || (count ?? 0) < 1 || (count ?? 0) > 60 || !firstDue)) {
      setNote({ tone: 'error', text: 'কিস্তির সংখ্যা ও প্রথম কিস্তির তারিখ দিন।' })
      return
    }

    const plan = planOn && count ? installmentPlan(amount, count, firstDue) : []
    if (planOn && plan.length === 0) {
      setNote({ tone: 'error', text: 'এই পরিমাণে কিস্তি ভাগ করা যায় না।' })
      return
    }
    const planText = plan.length
      ? `\nকিস্তি: ${bn(plan.length)}টি, প্রথম কিস্তি ${dateLabel(plan[0].due_on)}, প্রতিটি প্রায় ${tk(plan[0].amount)}`
      : '\nকিস্তি এখন যোগ করা হবে না। পরে অনুমোদিত তালিকা থেকে যোগ করা যাবে।'
    if (!window.confirm(
      `${member.name}\nবিনিয়োগ ${tk(amount)}\nউদ্দেশ্য: ${purpose}\nতারিখ: ${dateLabel(investOn)}${noteText ? `\nনোট: ${noteText}` : ''}${planText}\n\nবিনিয়োগটি অনুমোদিত হিসেবে সংরক্ষণ করবেন?`,
    )) return

    if (!entryKey.current) entryKey.current = crypto.randomUUID()
    setBusy(true)
    setNote(null)
    const { data: result, error } = await supabase().rpc('admin_record_investment', {
      p_member: member.id,
      p_amount: amount,
      p_purpose: purpose,
      p_date: investOn,
      p_note: noteText || null,
      p_installment_count: planOn ? count : null,
      p_first_due_on: planOn ? firstDue : null,
      p_idempotency_key: entryKey.current,
    })
    setBusy(false)
    if (error) {
      const uncertain = /fetch|network|timeout|failed/i.test(error.message)
      setNote({
        tone: 'error',
        text: uncertain
          ? 'সংযোগ বিচ্ছিন্ন হয়েছে। বিনিয়োগ সংরক্ষিত হয়ে থাকতে পারে — তালিকা হালনাগাদ করে দেখুন, তারপর প্রয়োজনে আবার চেষ্টা করুন।'
          : error.message,
      })
      await reload()
      return
    }
    entryKey.current = null
    form.reset()
    setMemberId('')
    setMemberQuery('')
    setPlanOn(false)
    const replayed = Boolean((result as { replayed?: boolean } | null)?.replayed)
    setNote({
      tone: 'success',
      text: replayed
        ? `${member.name} — এই বিনিয়োগ আগেই সংরক্ষিত হয়েছিল। দ্বিতীয়বার নেওয়া হয়নি।`
        : `${member.name} — ${tk(amount)} বিনিয়োগ অনুমোদিত হিসেবে সংরক্ষিত হয়েছে এবং সদস্যকে বার্তা পাঠানো হয়েছে।`,
    })
    await reload()
  }

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

      <div className="grid-4">
        <Stat label="পর্যালোচনাধীন" value={`${num(data.investmentTotals.pending_count)}টি`} hint="অনুমোদনের অপেক্ষায়" tone="amber" />
        <Stat label="অনুমোদিত বিনিয়োগ" value={tk(data.investmentTotals.approved_amount)} hint={`${num(data.investmentTotals.approved_count)}টি চলমান`} tone="green" />
        <Stat label="কিস্তি বাকি" value={tk(data.investmentTotals.outstanding)} hint="অনির্ধারিত অংশসহ" tone="red" />
        <Stat label="সর্বমোট আবেদন" value={`${num(data.investments.length)}টি`} tone="navy" />
      </div>

      <div className="panel-grid">
        <Card title="নতুন বিনিয়োগ এন্ট্রি" subtitle="সদস্যের আবেদন ছাড়াই অনুমোদিত বিনিয়োগ লিখুন">
          <form className="form" onSubmit={(e) => void recordInvestment(e)}>
            <Field label="সদস্য খুঁজুন">
              <input
                type="search"
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                placeholder="নাম, সদস্য নং বা মোবাইল"
              />
            </Field>
            <Field label="সদস্য" required>
              <select
                name="member"
                required
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
              >
                <option value="" disabled>সদস্য নির্বাচন করুন</option>
                {visibleMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {bn(m.member_no)}. {m.name}{m.phone ? ` — ${m.phone}` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-grid">
              <Field label="পরিমাণ (টাকা)" required>
                <input name="amount" type="number" min={1} step="0.01" required placeholder="যেমন: ৫০০০০" />
              </Field>
              <Field label="বিনিয়োগের তারিখ" required>
                <input name="date" type="date" defaultValue={todayISO()} required />
              </Field>
            </div>
            <Field label="উদ্দেশ্য / বিবরণ" required>
              <input name="purpose" maxLength={200} required placeholder="যেমন: ব্যবসা সম্প্রসারণ" />
            </Field>
            <Field label="নোট" hint="ঐচ্ছিক">
              <textarea name="note" rows={2} maxLength={500} placeholder="অভ্যন্তরীণ নোট" />
            </Field>
            <label className="check-row">
              <input type="checkbox" checked={planOn} onChange={(e) => setPlanOn(e.target.checked)} />
              <span>কিস্তির পরিকল্পনা এখনই যোগ করুন</span>
            </label>
            {planOn && (
              <div className="form-grid">
                <Field label="কিস্তির সংখ্যা" required>
                  <input name="installment_count" type="number" min={1} max={60} defaultValue={6} required />
                </Field>
                <Field label="প্রথম কিস্তির তারিখ" required>
                  <input name="first_due_on" type="date" defaultValue={todayISO()} required />
                </Field>
              </div>
            )}
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <BusyLabel busy={busy} idle="বিনিয়োগ সংরক্ষণ করুন" pending="সংরক্ষণ হচ্ছে…" />
              </button>
              <span className="small muted">সংরক্ষণের পর সদস্যের কাছে বার্তা যাবে।</span>
            </div>
          </form>
        </Card>
        <Card title="কীভাবে কাজ করে" subtitle="সরাসরি এন্ট্রির নিয়ম">
          <ul className="prose" style={{ paddingLeft: 20, fontSize: 14.5 }}>
            <li>এই ফর্ম সদস্যের আবেদন ছাড়াই বিনিয়োগ অনুমোদিত অবস্থায় সংরক্ষণ করে।</li>
            <li>শুধু সক্রিয় সদস্যের জন্য এন্ট্রি করা যায়।</li>
            <li>কিস্তি এখন ভাগ করতে পারেন, অথবা পরে অনুমোদিত তালিকা থেকে যোগ করতে পারেন।</li>
            <li>সংরক্ষণের পর অনুমোদিত তালিকা, পরিসংখ্যান ও অডিট লগ হালনাগাদ হয়।</li>
          </ul>
        </Card>
      </div>

      <Card title="পর্যালোচনাধীন আবেদন" subtitle="সদস্যদের নতুন বিনিয়োগের আবেদন">
        {pending.length === 0 ? (
          <Empty>কোনো আবেদন অপেক্ষমাণ নেই।</Empty>
        ) : (
          <Table head={['সদস্য', 'টাকা', 'উদ্দেশ্য', 'আবেদনের তারিখ', '']} minWidth={680}>
            {pending.map((inv) => (
              <tr key={inv.id}>
                <td>{memberName(data, inv.member_id)}</td>
                <td className="num">{tk(inv.amount)}</td>
                <td>{inv.purpose || '—'}</td>
                <td>{dateLabel(inv.requested_on)}</td>
                <td className="right">
                  <button type="button" className="btn btn-green btn-xs" disabled={busy} onClick={() => decide(inv, true)}>
                    <BusyLabel busy={busy} idle="অনুমোদন" pending="অনুমোদন হচ্ছে…" />
                  </button>
                  <button type="button" className="btn btn-danger btn-xs" disabled={busy} onClick={() => decide(inv, false)}>বাতিল</button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card title="অনুমোদিত বিনিয়োগ ও কিস্তি" subtitle="কিস্তি যোগ করুন, পরিশোধ চিহ্নিত করুন">
        {approved.length === 0 ? (
          <Empty>কোনো অনুমোদিত বিনিয়োগ নেই।</Empty>
        ) : (
          <div className="stack">
            {approved.map((inv) => {
              const summary = investmentSummary(inv.id, data.installments, Number(inv.amount))
              const isOpen = selected === inv.id
              const canClose = summary.unscheduled === 0 && summary.unpaid === 0 && summary.list.length > 0
              return (
                <div className="detail-box" key={inv.id}>
                  <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ color: 'var(--navy)', fontSize: 17 }}>{memberName(data, inv.member_id)}</strong>
                      <p className="small muted" style={{ marginTop: 2 }}>
                        বিনিয়োগ {tk(inv.amount)} · অনুমোদন {dateLabel(inv.approved_on)} · {inv.purpose || 'উদ্দেশ্য উল্লেখ নেই'}
                      </p>
                    </div>
                    <div className="actions">
                      <Badge tone={summary.due > 0 ? 'amber' : 'green'}>
                        বাকি {tk(summary.due)}
                      </Badge>
                      <button type="button" className="btn btn-outline btn-xs" onClick={() => setSelected(isOpen ? null : inv.id)}>
                        {isOpen ? 'গুটিয়ে নিন' : 'কিস্তি দেখুন'}
                      </button>
                      {canClose && (
                        <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void closeInvestment(inv)}>
                          সম্পন্ন করুন
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div style={{ marginTop: 14 }}>
                      {summary.list.length === 0 ? (
                        <Empty>এখনো কোনো কিস্তি নির্ধারণ করা হয়নি।</Empty>
                      ) : (
                        <Table head={['কিস্তির তারিখ', 'টাকা', 'অবস্থা', '']} minWidth={480}>
                          {summary.list.map((i) => (
                            <tr key={i.id}>
                              <td>{dateLabel(i.due_on)}</td>
                              <td className="num">{tk(i.amount)}</td>
                              <td>
                                {i.paid_on
                                  ? <Badge tone="green">পরিশোধিত · {dateLabel(i.paid_on)}</Badge>
                                  : <Badge tone="amber">বাকি</Badge>}
                              </td>
                              <td className="right">
                                {!i.paid_on && (
                                  <>
                                    <button type="button" className="btn btn-green btn-xs" disabled={busy} onClick={() => void markPaid(i.id)}>পরিশোধ</button>
                                    <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void cancelInstallment(i.id)}>বাতিল</button>
                                  </>
                                )}
                              </td>
                            </tr>
                          ))}
                        </Table>
                      )}

                      <form className="form-inline" style={{ marginTop: 14 }} onSubmit={(e) => void addInstallment(e, inv)}>
                        <Field label="কিস্তির টাকা" required>
                          <input name="amount" type="number" min={1} step={100} placeholder="যেমন: ৫০০০" required />
                        </Field>
                        <Field label="কিস্তির তারিখ" required>
                          <input name="due_on" type="date" defaultValue={todayISO()} required />
                        </Field>
                        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                          <BusyLabel busy={busy} idle="কিস্তি যোগ করুন" pending="সংরক্ষণ হচ্ছে…" />
                        </button>
                      </form>
                      {summary.unscheduled > 0 && (
                        <p className="table-note">এখনো {tk(summary.unscheduled)} কিস্তিতে ভাগ করা হয়নি। সম্পন্ন করতে পুরো অঙ্কের কিস্তি লাগবে।</p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {others.length > 0 && (
        <Card title="পুরোনো / বাতিল আবেদন">
          <Table head={['সদস্য', 'টাকা', 'অবস্থা', 'আবেদন']} minWidth={520}>
            {others.map((inv) => {
              const status = INVESTMENT_STATUS[inv.status]
              return (
                <tr key={inv.id} className="is-muted">
                  <td>{memberName(data, inv.member_id)}</td>
                  <td className="num">{tk(inv.amount)}</td>
                  <td><Badge tone={status.tone}>{status.label}</Badge></td>
                  <td>{dateLabel(inv.requested_on)}</td>
                </tr>
              )
            })}
          </Table>
        </Card>
      )}
    </div>
  )
}

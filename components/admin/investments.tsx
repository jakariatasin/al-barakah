'use client'

import { useState } from 'react'
import { BusyLabel } from '@/components/brand-loader'
import { Badge, Card, Empty, Field, Notice, Stat, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { memberName } from '@/lib/admin-data'
import { investmentSummary } from '@/lib/finance'
import { INVESTMENT_STATUS } from '@/lib/labels'
import { dateLabel, num, tk, todayISO } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { Investment } from '@/lib/types'

export function InvestmentsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [selected, setSelected] = useState<number | null>(null)

  const pending = data.investments.filter((i) => i.status === 'pending')
  const approved = data.investments.filter((i) => i.status === 'approved')
  const others = data.investments.filter((i) => i.status === 'rejected' || i.status === 'closed')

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

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

      <div className="grid-4">
        <Stat label="পর্যালোচনাধীন" value={`${num(data.investmentTotals.pending_count)}টি`} hint="অনুমোদনের অপেক্ষায়" tone="amber" />
        <Stat label="অনুমোদিত বিনিয়োগ" value={tk(data.investmentTotals.approved_amount)} hint={`${num(data.investmentTotals.approved_count)}টি চলমান`} tone="green" />
        <Stat label="কিস্তি বাকি" value={tk(data.investmentTotals.outstanding)} hint="অনির্ধারিত অংশসহ" tone="red" />
        <Stat label="সর্বমোট আবেদন" value={`${num(data.investments.length)}টি`} tone="navy" />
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

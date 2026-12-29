'use client'

import { useMemo, useState } from 'react'
import { BusyLabel } from '@/components/brand-loader'
import { Badge, Card, Empty, Field, Notice, Stat, Table } from '@/components/ui'
import { memberName, summaryOf, totalDue, type AdminData } from '@/lib/admin-data'
import { previewMonthlyPeriods } from '@/lib/finance'
import { METHODS } from '@/lib/labels'
import { bn, dateLabel, dateShort, monthLabel, num, tk, todayISO } from '@/lib/format'
import { supabase } from '@/lib/supabase'

export function DepositsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(40)

  const activeMembers = useMemo(() => data.members.filter((m) => m.active), [data.members])

  const names = useMemo(() => {
    const map = new Map<string, string>()
    for (const m of data.members) map.set(m.id, m.name)
    return map
  }, [data.members])

  const filtered = data.deposits.filter((d) => {
    if (!query.trim()) return true
    const q = query.trim().toLowerCase()
    return (
      (names.get(d.member_id) ?? '').toLowerCase().includes(q) ||
      (d.method ?? '').toLowerCase().includes(q) ||
      d.period.includes(q)
    )
  })

  async function recordDeposit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const memberId = String(formData.get('member') || '')
    const kind = String(formData.get('kind') || 'monthly')
    const months = Number(formData.get('months') || 1)
    const member = data.members.find((m) => m.id === memberId)
    if (!member) return

    const preview = kind === 'annual'
      ? [`বার্ষিক ${String(formData.get('date') || todayISO()).slice(0, 4)}`]
      : previewMonthlyPeriods(member, data.deposits.filter((d) => d.member_id === member.id), months)
          .map((period) => monthLabel(period))
    const detail = kind === 'annual'
      ? `বার্ষিক এককালীন ${tk(member.rate * 5)}`
      : `${bn(months)} মাসের সঞ্চয় (${tk(months * member.rate)})\nযে মাসগুলো জমা হবে: ${preview.join(', ') || '—'}`
    if (!window.confirm(`${member.name}: ${detail}\n\nজমা নিশ্চিত করবেন? জমা মোছা যায় না — ভুল হলে বাতিল করতে হবে।`)) return

    const idempotencyKey = crypto.randomUUID()
    setBusy(true)
    setNote(null)
    const { data: result, error } = await supabase().rpc('record_deposit', {
      p_member: memberId,
      p_kind: kind,
      p_months: months,
      p_date: String(formData.get('date')),
      p_method: String(formData.get('method') || ''),
      p_idempotency_key: idempotencyKey,
    })
    setBusy(false)
    if (error) {
      const uncertain = /fetch|network|timeout|failed/i.test(error.message)
      setNote({
        tone: 'error',
        text: uncertain
          ? 'সংযোগ বিচ্ছিন্ন হয়েছে। জমা হয়ে থাকতে পারে — তালিকা হালনাগাদ করে দেখুন, তারপর প্রয়োজনে আবার চেষ্টা করুন।'
          : error.message,
      })
      await reload()
      return
    }
    form.reset()
    const replayed = Boolean((result as { replayed?: boolean } | null)?.replayed)
    setNote({
      tone: 'success',
      text: replayed
        ? `${member.name} — এই জমা আগেই সংরক্ষিত হয়েছিল। দ্বিতীয়বার নেওয়া হয়নি।`
        : `${member.name} — ${kind === 'annual' ? `বার্ষিক এককালীন ${tk(member.rate * 5)}` : `${bn(months)} মাসের সঞ্চয়`} জমা হয়েছে এবং সদস্যকে বার্তা পাঠানো হয়েছে।`,
    })
    await reload()
  }

  async function reverseDeposit(depositId: number, memberId: string, label: string) {
    const reason = window.prompt(`${memberName(data, memberId)} — ${label} জমাটি বাতিল করবেন?\n\nবাতিলের কারণ লিখুন (ঐচ্ছিক):`, '')
    if (reason === null) return
    setBusy(true)
    setNote(null)
    const { error } = await supabase().rpc('reverse_deposit', {
      p_deposit: depositId,
      p_reason: reason,
    })
    setBusy(false)
    if (error) {
      setNote({ tone: 'error', text: error.message })
      return
    }
    setNote({ tone: 'success', text: 'জমাটি বাতিল করা হয়েছে। রেকর্ড অডিট লগে সংরক্ষিত আছে।' })
    await reload()
  }

  return (
    <div className="stack">
      <div className="grid-4">
        <Stat label="সক্রিয় জমা" value={tk(data.overview.savings)} hint={`${num(data.overview.active_deposit_count)}টি এন্ট্রি`} tone="green" />
        <Stat label="এই মাসে সংগ্রহ" value={tk(data.overview.collected_this_month)} hint={monthLabel(todayISO())} tone="blue" />
        <Stat label="বাতিল জমা" value={`${num(data.overview.reversed_count)}টি`} hint="ইতিহাসে সংরক্ষিত" tone="amber" />
        <Stat label="মোট বকেয়া" value={tk(totalDue(data))} hint="সব সদস্য" tone="red" />
      </div>

      <div className="panel-grid">
        <Card title="জমা তুলুন" subtitle="মাসিক সঞ্চয় বা বার্ষিক এককালীন">
          <form className="form" onSubmit={recordDeposit}>
            <Field label="সদস্য" required>
              <select name="member" required defaultValue="">
                <option value="" disabled>সদস্য নির্বাচন করুন</option>
                {activeMembers.map((m) => {
                  const due = summaryOf(data, m.id)?.due ?? 0
                  return (
                    <option key={m.id} value={m.id}>
                      {bn(m.member_no)}. {m.name} — {tk(m.rate)}, বকেয়া {tk(due)}
                    </option>
                  )
                })}
              </select>
            </Field>
            <div className="form-grid">
              <Field label="ধরন" required>
                <select name="kind" defaultValue="monthly">
                  <option value="monthly">মাসিক সঞ্চয়</option>
                  <option value="annual">বার্ষিক এককালীন</option>
                </select>
              </Field>
              <Field label="কত মাস" hint="মাসিক হলে (১–২৪)" required>
                <input name="months" type="number" min={1} max={24} defaultValue={1} />
              </Field>
            </div>
            <div className="form-grid">
              <Field label="গ্রহণের তারিখ" required>
                <input name="date" type="date" defaultValue={todayISO()} required />
              </Field>
              <Field label="মাধ্যম" required>
                <select name="method" defaultValue={METHODS[0]}>
                  {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
            </div>
            {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <BusyLabel busy={busy} idle="জমা নিশ্চিত করুন" pending="সংরক্ষণ হচ্ছে…" />
              </button>
              <span className="small muted">জমা দেওয়ার পর সদস্যের কাছে বার্তা যাবে।</span>
            </div>
          </form>
        </Card>

        <Card title="কীভাবে কাজ করে" subtitle="জমা ও বাতিলের নিয়ম">
          <ul className="prose" style={{ paddingLeft: 20, fontSize: 14.5 }}>
            <li>মাসিক জমা সর্বনিম্ন ১ মাস, সর্বোচ্চ ২৪ মাস একসঙ্গে নেওয়া যায়।</li>
            <li>প্রথমে সদস্যের যেসব মাসের জমা নেই সেগুলো পূরণ হয়, তারপর সর্বশেষ জমার পরের মাস থেকে শুরু হয়।</li>
            <li>একই বছরে একবারই বার্ষিক এককালীন জমা নেওয়া যায়।</li>
            <li>ভুল জমা হলে “বাতিল” করুন — রেকর্ড মুছে যায় না, ইতিহাসে থাকে।</li>
            <li>সব জমা ও বাতিল অডিট লগে স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়।</li>
          </ul>
          <Notice tone="warn" title="সতর্কতা">
            বাতিল করার আগে সদস্যকে জানান। বাতিলের বার্তা সদস্য প্যানেলে দেখা যাবে।
          </Notice>
        </Card>
      </div>

      <Card
        title="জমার তালিকা"
        subtitle="সর্বশেষ জমাগুলো আগে দেখানো হচ্ছে"
        action={
          <div className="actions">
            <input
              type="text"
              placeholder="সদস্য বা মাধ্যম খুঁজুন…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ height: 38, width: 220 }}
              aria-label="জমা খুঁজুন"
            />
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setLimit((v) => (v === 40 ? 500 : 40))}>
              {limit === 40 ? 'সব দেখান' : 'কম দেখান'}
            </button>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <Empty>কোনো জমা পাওয়া যায়নি।</Empty>
        ) : (
          <Table head={['জমার তারিখ', 'সদস্য', 'সময়কাল', 'টাকা', 'মাধ্যম', 'অবস্থা', '']} minWidth={820}>
            {filtered.slice(0, limit).map((d) => (
              <tr key={d.id} className={d.reversed_at ? 'is-muted' : undefined}>
                <td>{dateShort(d.received_on)}</td>
                <td>{memberName(data, d.member_id)}</td>
                <td>{d.kind === 'annual' ? `বার্ষিক ${bn(d.period.slice(0, 4))}` : monthLabel(d.period)}</td>
                <td className="num">{tk(d.amount)}</td>
                <td>{d.method || '—'}</td>
                <td>
                  {d.reversed_at
                    ? <Badge tone="red">বাতিল{d.reversal_reason ? ` — ${d.reversal_reason}` : ''}</Badge>
                    : <Badge tone="green">সক্রিয়</Badge>}
                </td>
                <td className="right">
                  {!d.reversed_at && (
                    <button
                      type="button"
                      className="btn btn-danger btn-xs"
                      disabled={busy}
                      onClick={() => reverseDeposit(d.id, d.member_id, `${monthLabel(d.period)} · ${tk(d.amount)}`)}
                    >
                      বাতিল
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
        <p className="table-note">
          {filtered.length > limit
            ? `${num(filtered.length)}টি এন্ট্রির মধ্যে ${num(limit)}টি দেখানো হচ্ছে।`
            : `মোট ${num(filtered.length)}টি এন্ট্রি।`}{' '}
          হিসাবের যোগফল সম্পূর্ণ ডেটা থেকে নেওয়া; তালিকা স্থিতিশীল ক্রমে সব জমা দেখায়।
        </p>
      </Card>

      <p className="small muted">আজ: {dateLabel(todayISO())}</p>
    </div>
  )
}

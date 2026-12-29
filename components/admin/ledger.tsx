'use client'

import { useState } from 'react'
import { BusyLabel } from '@/components/brand-loader'
import { Badge, Card, Empty, Field, Notice, Stat, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { dateLabel, dateShort, num, tk, todayISO } from '@/lib/format'
import { supabase } from '@/lib/supabase'

const CATEGORIES = [
  'সদস্য ফি', 'অনুদান', 'বিনিয়োগ আয়', 'ব্যাংক সুদ', 'কল্যাণ সহায়তা',
  'সভা ও আপ্যায়ন', 'যাতায়াত', 'স্টেশনারি', 'অন্যান্য',
]

export function LedgerTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const income = data.ledgerTotals.income
  const expense = data.ledgerTotals.expense
  const visible = data.ledger.filter((l) => !l.reversed_at)

  async function addEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const amount = Number(formData.get('amount'))
    if (!Number.isFinite(amount) || amount <= 0) {
      setNote({ tone: 'error', text: 'সঠিক টাকার পরিমাণ লিখুন।' })
      return
    }
    setBusy(true)
    setNote(null)
    const { error } = await supabase().from('ledger').insert({
      kind: String(formData.get('kind') || 'income'),
      category: String(formData.get('category') || '').trim() || null,
      amount,
      happened_on: String(formData.get('happened_on') || todayISO()),
      note: String(formData.get('note') || '').trim() || null,
    })
    setBusy(false)
    if (error) {
      setNote({ tone: 'error', text: error.message })
      return
    }
    form.reset()
    setNote({ tone: 'success', text: 'আয়-ব্যয়ের এন্ট্রি সংরক্ষণ হয়েছে।' })
    await reload()
  }

  async function reverseEntry(id: number) {
    const reason = window.prompt('এই এন্ট্রিটি বাতিল করবেন? রেকর্ড মুছে যাবে না।\n\nকারণ (ঐচ্ছিক):', '')
    if (reason === null) return
    setBusy(true)
    const { error } = await supabase().rpc('reverse_ledger_entry', { p_id: id, p_reason: reason })
    setBusy(false)
    if (error) {
      setNote({ tone: 'error', text: error.message })
      return
    }
    setNote({ tone: 'success', text: 'এন্ট্রি বাতিল করা হয়েছে।' })
    await reload()
  }

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

      <div className="grid-4">
        <Stat label="মোট আয়" value={tk(income)} hint={`${num(data.ledgerTotals.income_count)}টি এন্ট্রি`} tone="green" />
        <Stat label="মোট ব্যয়" value={tk(expense)} hint={`${num(data.ledgerTotals.expense_count)}টি এন্ট্রি`} tone="red" />
        <Stat label="তহবিলের স্থিতি" value={tk(data.ledgerTotals.fund)} hint="আয় − ব্যয়" tone={data.ledgerTotals.fund >= 0 ? 'navy' : 'red'} />
        <Stat label="মোট জমা" value={tk(data.total)} hint="সদস্যদের সঞ্চয়" tone="blue" />
      </div>

      <div className="panel-grid">
        <Card title="নতুন এন্ট্রি" subtitle="সমিতির আয় বা ব্যয় যুক্ত করুন">
          <form className="form" onSubmit={addEntry}>
            <div className="form-grid">
              <Field label="ধরন" required>
                <select name="kind" defaultValue="income">
                  <option value="income">আয়</option>
                  <option value="expense">ব্যয়</option>
                </select>
              </Field>
              <Field label="খাত" hint="যেমন: সভা ও আপ্যায়ন">
                <input name="category" list="ledger-categories" maxLength={80} placeholder="খাত নির্বাচন বা লিখুন" />
                <datalist id="ledger-categories">
                  {CATEGORIES.map((c) => <option key={c} value={c} />)}
                </datalist>
              </Field>
            </div>
            <div className="form-grid">
              <Field label="টাকার পরিমাণ" required>
                <input name="amount" type="number" min={1} step={1} placeholder="যেমন: ৫০০০" required />
              </Field>
              <Field label="তারিখ" required>
                <input name="happened_on" type="date" defaultValue={todayISO()} required />
              </Field>
            </div>
            <Field label="বিবরণ">
              <input name="note" maxLength={200} placeholder="সংক্ষিপ্ত বিবরণ" />
            </Field>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <BusyLabel busy={busy} idle="এন্ট্রি সংরক্ষণ করুন" pending="সংরক্ষণ হচ্ছে…" />
              </button>
            </div>
          </form>
        </Card>

        <Card title="সতর্কতা ও নিয়ম">
          <ul className="prose" style={{ paddingLeft: 20, fontSize: 14.5 }}>
            <li>সদস্যদের জমা এখানে নয় — জমা ট্যাব থেকে নিতে হবে।</li>
            <li>এই খাতা শুধু সমিতির প্রকৃত আয় ও ব্যয়ের জন্য।</li>
            <li>প্রতিটি এন্ট্রি অডিট লগে সংরক্ষিত থাকে।</li>
            <li>ভুল এন্ট্রি বাতিল করুন — রেকর্ড মুছে যায় না।</li>
          </ul>
          <Notice tone="info" title="তহবিল">
            বর্তমান তহবিলের স্থিতি: <strong>{tk(data.ledgerTotals.fund)}</strong>
          </Notice>
        </Card>
      </div>

      <Card title="আয়-ব্যয়ের তালিকা">
        {visible.length === 0 ? (
          <Empty>এখনো কোনো এন্ট্রি নেই।</Empty>
        ) : (
          <Table head={['তারিখ', 'ধরন', 'খাত', 'বিবরণ', 'টাকা', '']} minWidth={720}>
            {visible.map((l) => (
              <tr key={l.id}>
                <td>{dateShort(l.happened_on)}</td>
                <td>{l.kind === 'income' ? <Badge tone="green">আয়</Badge> : <Badge tone="red">ব্যয়</Badge>}</td>
                <td>{l.category || '—'}</td>
                <td>{l.note || '—'}</td>
                <td className="num right" style={{ color: l.kind === 'income' ? '#33702a' : 'var(--red)' }}>
                  {l.kind === 'income' ? '+' : '−'} {tk(l.amount)}
                </td>
                <td className="right">
                  <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void reverseEntry(l.id)}>বাতিল</button>
                </td>
              </tr>
            ))}
          </Table>
        )}
        <p className="table-note">যোগফল সম্পূর্ণ খাতা থেকে নেওয়া। আজ: {dateLabel(todayISO())}</p>
      </Card>
    </div>
  )
}

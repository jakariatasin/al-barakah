'use client'

import { useMemo, useState } from 'react'
import { BusyLabel } from '@/components/brand-loader'
import { Badge, Card, Empty, Field, Notice, Stat } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { memberName } from '@/lib/admin-data'
import { OPINION_STATUS } from '@/lib/labels'
import { bn, num, timeLabel, timestampDateLabel } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { Opinion } from '@/lib/types'

export function OpinionsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [replying, setReplying] = useState<number | null>(null)
  const [filter, setFilter] = useState<'all' | 'new' | 'answered'>('all')

  const filtered = useMemo(() => {
    if (filter === 'new') return data.opinions.filter((o) => o.status === 'new')
    if (filter === 'answered') return data.opinions.filter((o) => o.status === 'answered')
    return data.opinions
  }, [data.opinions, filter])

  const unread = data.opinions.filter((o) => o.status === 'new').length

  async function saveReply(event: React.FormEvent<HTMLFormElement>, opinion: Opinion) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const reply = String(formData.get('reply') || '').trim()
    if (!reply) {
      setNote({ tone: 'error', text: 'উত্তর লিখুন।' })
      return
    }
    setBusy(true)
    setNote(null)
    const { error } = await supabase()
      .from('opinions')
      .update({ reply, status: 'answered', replied_at: new Date().toISOString() })
      .eq('id', opinion.id)
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    setReplying(null)
    setNote({ tone: 'success', text: 'উত্তর সংরক্ষণ হয়েছে।' })
    await reload()
  }

  async function markRead(opinion: Opinion) {
    if (opinion.status !== 'new') return
    await supabase().from('opinions').update({ status: 'read' }).eq('id', opinion.id)
    await reload()
  }

  async function remove(opinion: Opinion) {
    if (!window.confirm('এই মতামতটি মুছে ফেলবেন?')) return
    setBusy(true)
    const { error } = await supabase().from('opinions').delete().eq('id', opinion.id)
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    setNote({ tone: 'success', text: 'মতামত মুছে ফেলা হয়েছে।' })
    await reload()
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const body = String(formData.get('body') || '').trim()
    const target = String(formData.get('target') || 'all')
    if (!body) {
      setNote({ tone: 'error', text: 'বার্তা লিখুন।' })
      return
    }
    const targets = target === 'all' ? data.members.filter((m) => m.active) : data.members.filter((m) => m.id === target)
    if (targets.length === 0) {
      setNote({ tone: 'error', text: 'প্রাপক পাওয়া যায়নি।' })
      return
    }
    setBusy(true)
    setNote(null)
    const { error } = await supabase().from('messages').insert(
      targets.map((m) => ({ member_id: m.id, body })),
    )
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    form.reset()
    setNote({ tone: 'success', text: `${num(targets.length)} জন সদস্যকে বার্তা পাঠানো হয়েছে।` })
    await reload()
  }

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

      <div className="grid-4">
        <Stat label="নতুন মতামত" value={`${num(unread)}টি`} hint="পড়া হয়নি" tone={unread ? 'amber' : 'green'} />
        <Stat label="উত্তর দেওয়া" value={`${num(data.opinions.filter((o) => o.status === 'answered').length)}টি`} tone="green" />
        <Stat label="মোট মতামত" value={`${num(data.opinions.length)}টি`} tone="navy" />
        <Stat label="পাঠানো বার্তা" value={`${num(data.messages.length)}টি`} hint="সাম্প্রতিক ২০০" tone="blue" />
      </div>

      <Card
        title="মতামত ও প্রশ্ন"
        subtitle="যোগাযোগ পাতা ও সদস্য প্যানেল থেকে আসা বার্তা"
        action={
          <div className="actions">
            <select value={filter} onChange={(e) => setFilter(e.target.value as 'all' | 'new' | 'answered')} style={{ height: 38, width: 150 }}>
              <option value="all">সব</option>
              <option value="new">শুধু নতুন</option>
              <option value="answered">উত্তর দেওয়া</option>
            </select>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <Empty>কোনো মতামত নেই।</Empty>
        ) : (
          <div className="stack">
            {filtered.map((o) => {
              const status = OPINION_STATUS[o.status]
              return (
                <div className="detail-box" key={o.id}>
                  <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div>
                      <strong>{o.subject || 'সাধারণ মতামত'}</strong>
                      <p className="small muted" style={{ marginTop: 2 }}>
                        {o.name}{o.phone ? ` · ${o.phone}` : ''}{o.member_id ? ' · সদস্য' : ' · অতিথি'} · {timeLabel(o.created_at)}
                      </p>
                    </div>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <p className="small" style={{ marginTop: 8, whiteSpace: 'pre-line', color: 'var(--ink)' }}>{o.body}</p>

                  {o.reply && (
                    <div className="notice notice-success" style={{ marginTop: 10 }}>
                      <strong className="notice-title">উত্তর ({timestampDateLabel(o.replied_at)})</strong>
                      {o.reply}
                    </div>
                  )}

                  {replying === o.id ? (
                    <form className="form" style={{ marginTop: 12 }} onSubmit={(e) => void saveReply(e, o)}>
                      <Field label="উত্তর" required>
                        <textarea name="reply" rows={3} defaultValue={o.reply ?? ''} required />
                      </Field>
                      <div className="form-actions">
                        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                          <BusyLabel busy={busy} idle="উত্তর সংরক্ষণ" pending="সংরক্ষণ হচ্ছে…" />
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReplying(null)}>বাতিল</button>
                      </div>
                    </form>
                  ) : (
                    <div className="actions" style={{ marginTop: 10 }}>
                      <button type="button" className="btn btn-outline btn-xs" onClick={() => { setReplying(o.id); void markRead(o) }}>
                        {o.reply ? 'উত্তর সম্পাদনা' : 'উত্তর দিন'}
                      </button>
                      <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void remove(o)}>মুছুন</button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <div className="panel-grid">
        <Card title="সদস্যকে বার্তা পাঠান" subtitle="বার্তা সদস্যের প্যানেলে দেখা যাবে">
          <form className="form" onSubmit={sendMessage}>
            <Field label="প্রাপক" required>
              <select name="target" defaultValue="all">
                <option value="all">সব সক্রিয় সদস্য</option>
                {data.members.map((m) => (
                  <option key={m.id} value={m.id}>{bn(m.member_no)}. {m.name}</option>
                ))}
              </select>
            </Field>
            <Field label="বার্তা" required>
              <textarea name="body" rows={4} maxLength={1000} required placeholder="যেমন: আগামী ১৫ তারিখের মধ্যে জমা সম্পন্ন করুন…" />
            </Field>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <BusyLabel busy={busy} idle="বার্তা পাঠান" pending="পাঠানো হচ্ছে…" />
              </button>
            </div>
          </form>
        </Card>

        <Card title="সাম্প্রতিক পাঠানো বার্তা">
          {data.messages.length === 0 ? (
            <Empty>কোনো বার্তা নেই।</Empty>
          ) : (
            <div className="list">
              {data.messages.slice(0, 12).map((m) => (
                <div className="list-item" key={m.id}>
                  <div>
                    <div className="list-title" style={{ fontSize: 14.5 }}>{memberName(data, m.member_id)}</div>
                    <p className="list-text">{m.body}</p>
                  </div>
                  <span className="small muted" style={{ whiteSpace: 'nowrap' }}>{timeLabel(m.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}

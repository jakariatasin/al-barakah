'use client'

import { useState } from 'react'
import { Badge, Card, Empty, Field, Notice, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { ACTION_LABELS, ENTITY_LABELS } from '@/lib/labels'
import { timeLabel } from '@/lib/format'
import { supabase } from '@/lib/supabase'

export function AuditTab({ data }: { data: AdminData }) {
  return (
    <div className="stack">
      <Card title="অডিট লগ" subtitle="কে, কখন, কী পরিবর্তন করেছেন — সর্বশেষ ২০০টি">
        {data.audit.length === 0 ? (
          <Empty>কোনো লগ নেই।</Empty>
        ) : (
          <Table head={['সময়', 'ব্যক্তি', 'কাজ', 'বিষয়', 'আইডি']} minWidth={820}>
            {data.audit.map((a) => (
              <tr key={a.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{timeLabel(a.created_at)}</td>
                <td>{a.actor_name || 'সিস্টেম'}</td>
                <td>
                  <Badge tone={a.action === 'DELETE' ? 'red' : a.action === 'INSERT' ? 'green' : 'blue'}>
                    {ACTION_LABELS[a.action] || a.action}
                  </Badge>
                </td>
                <td>{ENTITY_LABELS[a.entity] || a.entity}</td>
                <td>
                  <details>
                    <summary style={{ cursor: 'pointer' }} className="small muted">
                      {a.entity_id ? a.entity_id.slice(0, 8) : '—'}
                    </summary>
                    <pre className="small" style={{ whiteSpace: 'pre-wrap', maxWidth: 420, margin: '6px 0 0' }}>
                      {JSON.stringify(a.detail, null, 2)}
                    </pre>
                  </details>
                </td>
              </tr>
            ))}
          </Table>
        )}
        <p className="table-note">
          ডেটাবেজ ট্রিগার দিয়ে প্রতিটি পরিবর্তন স্বয়ংক্রিয়ভাবে লগ হয়। সার্ভার API দিয়ে সদস্য
          যোগ বা পাসওয়ার্ড রিসেট করলেও লগ হয়।
        </p>
      </Card>
    </div>
  )
}

const SETTING_FIELDS: { key: string; label: string; hint?: string; type?: string }[] = [
  { key: 'org_name', label: 'সংগঠনের নাম' },
  { key: 'tagline', label: 'স্লোগান' },
  { key: 'address', label: 'ঠিকানা' },
  { key: 'phone', label: 'মোবাইল নম্বর', type: 'tel' },
  { key: 'email', label: 'ইমেইল', type: 'email' },
  { key: 'facebook', label: 'ফেসবুক লিংক', type: 'url', hint: 'https://facebook.com/…' },
  { key: 'established', label: 'প্রতিষ্ঠার বছর' },
]

export function SettingsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const rows = SETTING_FIELDS.map((f) => ({
      key: f.key,
      value: String(formData.get(f.key) || '').trim(),
      updated_at: new Date().toISOString(),
    }))
    setBusy(true)
    setNote(null)
    const { error } = await supabase().from('settings').upsert(rows, { onConflict: 'key' })
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    setNote({ tone: 'success', text: 'সেটিংস সংরক্ষণ হয়েছে। পাবলিক পাতায় সাথে সাথে দেখা যাবে।' })
    await reload()
  }

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

      <Card title="সাইট সেটিংস" subtitle="যোগাযোগ ও পরিচিতি পাতায় এই তথ্য দেখা যায়">
        <form className="form" onSubmit={save}>
          <div className="form-grid">
            {SETTING_FIELDS.map((f) => (
              <Field key={f.key} label={f.label} hint={f.hint}>
                <input
                  name={f.key}
                  type={f.type ?? 'text'}
                  defaultValue={data.settings[f.key] ?? ''}
                  maxLength={300}
                />
              </Field>
            ))}
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'সংরক্ষণ হচ্ছে…' : 'সেটিংস সংরক্ষণ করুন'}
            </button>
          </div>
        </form>
      </Card>

      <Card title="সমিতির নিয়ম (কোডে নির্ধারিত)">
        <dl className="kv">
          <dt>মাসিক হার</dt>
          <dd>৳ ১,০০০ বা ৳ ২,০০০ (সদস্য অনুযায়ী)</dd>
          <dt>বকেয়ার তারিখ</dt>
          <dd>প্রতি মাসের ১৫ তারিখের পর</dd>
          <dt>বার্ষিক এককালীন</dt>
          <dd>মাসিক হার × ৫, প্রতি বছর ৩১ ডিসেম্বরের মধ্যে</dd>
          <dt>সর্বোচ্চ অ্যাডমিন</dt>
          <dd>৩ জন</dd>
          <dt>জমা বাতিল</dt>
          <dd>শুধু অ্যাডমিন, কারণসহ; রেকর্ড মুছে না গিয়ে বাতিল হিসেবে থাকে</dd>
        </dl>
        <Notice tone="warn" title="নিয়ম পরিবর্তন">
          এই নিয়মগুলো `lib/constants.ts` ও `supabase/schema.sql`-এ নির্ধারিত। পরিবর্তন করতে
          ডেভেলপারের সহায়তা নিন।
        </Notice>
      </Card>
    </div>
  )
}

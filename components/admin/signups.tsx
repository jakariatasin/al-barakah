'use client'

import { useState } from 'react'
import { BusyLabel } from '@/components/brand-loader'
import { Card, Empty, Notice, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { bn, timeLabel } from '@/lib/format'
import { accessToken } from '@/lib/supabase'

export function SignupsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const pending = data.members.filter((m) => m.login_status === 'pending')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function review(memberId: string, approve: boolean) {
    setBusy(true)
    setNote(null)
    try {
      const token = await accessToken()
      const res = await fetch('/api/admin/signups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ member_id: memberId, approve }),
      })
      const reply = (await res.json()) as { error?: string }
      if (!res.ok) {
        setNote({ tone: 'error', text: reply.error || 'সিদ্ধান্ত সংরক্ষণ হয়নি।' })
      } else {
        setNote({
          tone: 'success',
          text: approve ? 'সাইন আপ অনুমোদন করা হয়েছে।' : 'সাইন আপ বাতিল করা হয়েছে।',
        })
        await reload()
      }
    } catch {
      setNote({ tone: 'error', text: 'সার্ভারের সঙ্গে সংযোগ ব্যর্থ হয়েছে।' })
    }
    setBusy(false)
  }

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}
      <Card title="অপেক্ষমাণ সাইন আপ" subtitle="অনুমোদনের পর সদস্য লগইন করে প্যানেল ব্যবহার করতে পারবেন">
        {pending.length === 0 ? (
          <Empty>এখন কোনো সাইন আপ অপেক্ষমাণ নেই।</Empty>
        ) : (
          <Table head={['নাম', 'সদস্য নং', 'মোবাইল', 'সময়', '']} minWidth={640}>
            {pending.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td className="num">{bn(m.member_no)}</td>
                <td>{m.phone || '—'}</td>
                <td>{m.login_requested_at ? timeLabel(m.login_requested_at) : '—'}</td>
                <td className="right">
                  <button type="button" className="btn btn-primary btn-xs" disabled={busy} onClick={() => void review(m.id, true)}>
                    <BusyLabel busy={busy} idle="অনুমোদন" pending="অনুমোদন হচ্ছে…" />
                  </button>
                  <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void review(m.id, false)}>
                    বাতিল
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  )
}

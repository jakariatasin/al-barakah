'use client'

import { useMemo, useState } from 'react'
import { BusyLabel } from '@/components/brand-loader'
import { Badge, Card, Empty, Field, Modal, Notice, Stat, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { nextMemberNo } from '@/lib/finance'
import { summaryOf, totalDue } from '@/lib/admin-data'
import { bn, num, tk, todayISO } from '@/lib/format'
import { MIN_PASSWORD_LENGTH } from '@/lib/constants'
import { passwordIssue } from '@/lib/password'
import type { Member } from '@/lib/types'
import { accessToken } from '@/lib/supabase'

type ApiReply = { member?: Member; error?: string }

export function MembersTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState<Member | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [query, setQuery] = useState('')

  const duesByMember = useMemo(() => {
    const map = new Map<string, { due: number; paidCount: number }>()
    for (const m of data.members) {
      const summary = summaryOf(data, m.id)
      map.set(m.id, { due: summary?.due ?? 0, paidCount: summary?.paid_count ?? 0 })
    }
    return map
  }, [data])

  const filtered = data.members.filter((m) => {
    if (!query.trim()) return true
    const q = query.trim().toLowerCase()
    return m.name.toLowerCase().includes(q) || (m.phone ?? '').includes(q) || String(m.member_no) === q
  })

  const adminCount = data.members.filter((m) => m.is_admin).length
  const inactiveCount = data.members.filter((m) => !m.active).length

  function openNew() {
    setEditing(null)
    setOpen(true)
    setNote(null)
  }

  function openEdit(member: Member) {
    setEditing(member)
    setOpen(true)
    setNote(null)
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const password = String(formData.get('password') || '')
    const payload: Record<string, unknown> = {
      member_no: Number(formData.get('member_no')),
      name: String(formData.get('name') || '').trim(),
      phone: String(formData.get('phone') || '').replace(/[^0-9]/g, ''),
      rate: Number(formData.get('rate')),
      address: String(formData.get('address') || '').trim(),
      is_admin: formData.get('is_admin') === 'on',
      active: formData.get('active') === 'on',
      joined_on: String(formData.get('joined_on') || todayISO()),
      dues_start_on: String(formData.get('dues_start_on') || todayISO()),
    }
    if (password) payload.password = password
    if (editing) {
      payload.id = editing.id
      if (editing.updated_at) payload.updated_at = editing.updated_at
    }

    if (!payload.name) {
      setNote({ tone: 'error', text: 'সদস্যের নাম লিখুন।' })
      return
    }
    if (!/^01[3-9][0-9]{8}$/.test(String(payload.phone))) {
      setNote({ tone: 'error', text: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন 01712345678)।' })
      return
    }
    if (password) {
      const issue = passwordIssue(password)
      if (issue) {
        setNote({ tone: 'error', text: issue })
        return
      }
    }

    setBusy(true)
    setNote(null)
    try {
      const token = await accessToken()
      const res = await fetch('/api/admin/member', {
        method: editing ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      })
      const reply = (await res.json()) as ApiReply
      if (!res.ok) {
        setNote({ tone: 'error', text: reply.error || 'সংরক্ষণ করা যায়নি।' })
        setBusy(false)
        return
      }
      setNote({
        tone: 'success',
        text: editing
          ? `${payload.name} — তথ্য হালনাগাদ হয়েছে।`
          : `${payload.name} — সদস্য যোগ হয়েছে। তিনি নিজের নম্বর দিয়ে সাইন আপ করবেন।`,
      })
      setOpen(false)
      setEditing(null)
      await reload()
    } catch {
      setNote({ tone: 'error', text: 'সার্ভারের সঙ্গে সংযোগ ব্যর্থ হয়েছে।' })
    }
    setBusy(false)
  }

  async function unlinkLogin(member: Member) {
    if (!window.confirm(`${member.name} — লগইন খুলে দেবেন? তিনি আবার সাইন আপ করতে পারবেন।`)) return
    setBusy(true)
    try {
      const token = await accessToken()
      const res = await fetch('/api/admin/signups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ member_id: member.id, unlink: true }),
      })
      const reply = (await res.json()) as ApiReply
      if (!res.ok) setNote({ tone: 'error', text: reply.error || 'লগইন খোলা যায়নি।' })
      else {
        setNote({ tone: 'success', text: `${member.name} — লগইন খোলা হয়েছে।` })
        await reload()
      }
    } catch {
      setNote({ tone: 'error', text: 'সার্ভারের সঙ্গে সংযোগ ব্যর্থ হয়েছে।' })
    }
    setBusy(false)
  }

  async function toggleActive(member: Member) {
    setBusy(true)
    try {
      const token = await accessToken()
      const res = await fetch('/api/admin/member', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ id: member.id, active: !member.active }),
      })
      const reply = (await res.json()) as ApiReply
      if (!res.ok) {
        setNote({ tone: 'error', text: reply.error || 'পরিবর্তন করা যায়নি।' })
      } else {
        setNote({
          tone: 'success',
          text: member.active
            ? `${member.name} — নিষ্ক্রিয় করা হয়েছে। লগইন বন্ধ, নতুন জমা ও আবেদন বন্ধ; পুরোনো হিসাব অ্যাডমিন দেখতে পারবেন।`
            : `${member.name} — সক্রিয় করা হয়েছে।`,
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

      <div className="grid-4">
        <Stat label="মোট সদস্য" value={`${num(data.members.length)} জন`} hint={`সক্রিয় ${num(data.members.length - inactiveCount)} জন`} tone="navy" />
        <Stat label="অ্যাডমিন" value={`${num(adminCount)} জন`} hint="সর্বোচ্চ ৩ জন" tone="blue" />
        <Stat label="নিষ্ক্রিয়" value={`${num(inactiveCount)} জন`} hint="লগইন ও নতুন জমা বন্ধ" tone="amber" />
        <Stat label="মোট বকেয়া" value={tk(totalDue(data))} hint="সব সদস্য" tone="red" />
      </div>

      <Card
        title="সদস্য ব্যবস্থাপনা"
        subtitle="সদস্য যোগ, তথ্য সংশোধন ও পাসওয়ার্ড রিসেট"
        action={
          <div className="actions">
            <input
              type="text"
              placeholder="নাম / মোবাইল খুঁজুন…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ height: 38, width: 200 }}
              aria-label="সদস্য খুঁজুন"
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>নতুন সদস্য</button>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <Empty>কোনো সদস্য পাওয়া যায়নি।</Empty>
        ) : (
          <Table head={['নং', 'নাম ও মোবাইল', 'হার', 'পরিশোধিত', 'বকেয়া', 'ভূমিকা', 'অবস্থা', '']} minWidth={880}>
            {filtered.map((m) => {
              const dues = duesByMember.get(m.id)
              return (
                <tr key={m.id} className={m.active ? undefined : 'is-muted'}>
                  <td className="num">{bn(m.member_no)}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{m.name}</div>
                    <div className="small muted">{m.phone || 'মোবাইল নেই'}</div>
                  </td>
                  <td className="num">{tk(m.rate)}</td>
                  <td className="num">{num(dues?.paidCount ?? 0)} মাস</td>
                  <td className="num" style={{ color: (dues?.due ?? 0) > 0 ? 'var(--red)' : undefined }}>
                    {tk(dues?.due ?? 0)}
                  </td>
                  <td>{m.is_admin ? <Badge tone="blue">অ্যাডমিন</Badge> : <Badge>সদস্য</Badge>}</td>
                  <td>{m.active ? <Badge tone="green">সক্রিয়</Badge> : <Badge tone="red">নিষ্ক্রিয়</Badge>}</td>
                  <td className="right">
                    <button type="button" className="btn btn-outline btn-xs" onClick={() => openEdit(m)}>সম্পাদনা</button>
                    {m.auth_id && m.member_no !== 0 ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        disabled={busy}
                        onClick={() => void unlinkLogin(m)}
                      >
                        লগইন খুলুন
                      </button>
                    ) : null}
                    <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void toggleActive(m)}>
                      {m.active ? 'নিষ্ক্রিয়' : 'সক্রিয়'}
                    </button>
                  </td>
                </tr>
              )
            })}
          </Table>
        )}
        <p className="table-note">
          সদস্য যোগ করার পর তিনি নিজের মোবাইল নম্বর দিয়ে সাইন আপ করবেন; অ্যাডমিন অনুমোদন করলে লগইন চালু হয়।
          পুরোনো সদস্যদের বকেয়া ডিফল্টভাবে ২০২৬ জানুয়ারি থেকে গণনা হয়। নতুন সদস্যের বকেয়া তাঁর যোগদানের মাস থেকে শুরু হয় — সম্পাদনা করে বদলানো যায়।
        </p>
      </Card>

      <Modal
        open={open}
        title={editing ? `${editing.name} — তথ্য সংশোধন` : 'নতুন সদস্য যোগ করুন'}
        onClose={() => {
          setOpen(false)
          setEditing(null)
        }}
        wide
      >
        <form className="form" onSubmit={save} key={editing?.id ?? 'new'}>
          <div className="form-grid-3">
            <Field label="সদস্য নম্বর" required>
              <input
                name="member_no"
                type="number"
                min={1}
                defaultValue={editing?.member_no ?? nextMemberNo(data.members)}
                required
              />
            </Field>
            <Field label="মাসিক হার" required>
              <select name="rate" defaultValue={String(editing?.rate ?? 1000)}>
                <option value="1000">৳ ১,০০০</option>
                <option value="2000">৳ ২,০০০</option>
              </select>
            </Field>
            <Field label="মোবাইল নম্বর" required hint="এটি দিয়েই লগইন হবে">
              <input
                name="phone"
                type="tel"
                inputMode="numeric"
                maxLength={11}
                defaultValue={editing?.phone ?? ''}
                placeholder="01XXXXXXXXX"
                required
              />
            </Field>
          </div>

          <Field label="পূর্ণ নাম" required>
            <input name="name" defaultValue={editing?.name ?? ''} maxLength={100} required placeholder="সদস্যের নাম" />
          </Field>

          <Field label="ঠিকানা" hint="ঐচ্ছিক">
            <input name="address" defaultValue={editing?.address ?? ''} maxLength={200} placeholder="গ্রাম/শহর, জেলা" />
          </Field>

          <div className="form-grid">
            <Field label="যোগদানের তারিখ" required>
              <input name="joined_on" type="date" defaultValue={editing?.joined_on ?? todayISO()} required />
            </Field>
            <Field label="বকেয়া শুরুর মাস" required hint="এই মাস থেকে মাসিক বকেয়া গণনা হবে">
              <input name="dues_start_on" type="date" defaultValue={editing?.dues_start_on ?? todayISO()} required />
            </Field>
          </div>

          <Field
            label={editing ? 'নতুন পাসওয়ার্ড' : 'পাসওয়ার্ড'}
            required={false}
            hint={
              editing
                ? editing.auth_id
                  ? 'খালি রাখলে পাসওয়ার্ড বদলাবে না'
                  : 'এই সদস্যের লগইন নেই — অ্যাকাউন্ট তৈরি করতে পাসওয়ার্ড দিন'
                : `অন্তত ${MIN_PASSWORD_LENGTH} অক্ষর, অক্ষর ও সংখ্যাসহ`
            }
          >
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={0}
              placeholder={
                editing
                  ? editing.auth_id
                    ? 'পরিবর্তন না করতে চাইলে খালি রাখুন'
                    : 'লগইন তৈরি করতে পাসওয়ার্ড দিন'
                  : 'পাসওয়ার্ড'
              }
            />
          </Field>

          <div className="actions" style={{ gap: 20 }}>
            {editing?.member_no === 0 ? (
              <label className="check">
                <input type="checkbox" name="is_admin" defaultChecked disabled />
                অ্যাডমিন (শুধু সদস্য নং ০)
              </label>
            ) : null}
            <label className="check">
              <input type="checkbox" name="active" defaultChecked={editing?.active ?? true} />
              সক্রিয় সদস্য
            </label>
          </div>

          <Notice tone="info">
            {editing
              ? 'মোবাইল নম্বর বদলালে লগইনের ঠিকানাও বদলে যাবে। হার বদলালে বকেয়ার হিসাব নতুন হারে হবে — পুরোনো জমার টাকা অপরিবর্তিত থাকবে।'
              : 'সদস্য যোগ করলে অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে তৈরি হয়। প্রথম লগইনে সদস্যকে নিজের পাসওয়ার্ড বদলাতে হবে।'}
          </Notice>

          {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <BusyLabel busy={busy} idle={editing ? 'পরিবর্তন সংরক্ষণ করুন' : 'সদস্য যোগ করুন'} pending="সংরক্ষণ হচ্ছে…" />
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setOpen(false)
                setEditing(null)
              }}
            >
              বাতিল
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

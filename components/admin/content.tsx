'use client'

import { useState } from 'react'
import { BusyLabel } from '@/components/brand-loader'
import { Badge, Card, Empty, Field, Notice, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { PROJECT_STATUS } from '@/lib/labels'
import { dateShort, timestampDateLabel, timestampDateShort, tk, todayISO } from '@/lib/format'
import { isHttpUrl } from '@/lib/urls'
import { supabase } from '@/lib/supabase'
import type { DocumentItem, Project } from '@/lib/types'

type Note = { tone: 'success' | 'error'; text: string } | null

export function ProjectsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState<Project | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note>(null)

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const title = String(formData.get('title') || '').trim()
    if (!title) {
      setNote({ tone: 'error', text: 'প্রকল্পের নাম লিখুন।' })
      return
    }
    const payload = {
      title,
      summary: String(formData.get('summary') || '').trim() || null,
      description: String(formData.get('description') || '').trim() || null,
      status: String(formData.get('status') || 'ongoing'),
      budget: formData.get('budget') ? Number(formData.get('budget')) : null,
      start_on: String(formData.get('start_on') || '') || null,
      end_on: String(formData.get('end_on') || '') || null,
      published: formData.get('published') === 'on',
    }
    setBusy(true)
    setNote(null)
    const { error } = editing
      ? await supabase().from('projects').update(payload).eq('id', editing.id)
      : await supabase().from('projects').insert(payload)
    setBusy(false)
    if (error) {
      setNote({ tone: 'error', text: error.message })
      return
    }
    form.reset()
    setEditing(null)
    setNote({ tone: 'success', text: editing ? 'প্রকল্প হালনাগাদ হয়েছে।' : 'নতুন প্রকল্প যোগ হয়েছে।' })
    await reload()
  }

  async function togglePublish(p: Project) {
    setBusy(true)
    const { error } = await supabase().from('projects').update({ published: !p.published }).eq('id', p.id)
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    setNote({ tone: 'success', text: p.published ? 'প্রকল্প অপ্রকাশিত হয়েছে।' : 'প্রকল্প প্রকাশিত হয়েছে।' })
    await reload()
  }

  async function remove(p: Project) {
    if (!window.confirm(`“${p.title}” প্রকল্পটি মুছে ফেলবেন?`)) return
    setBusy(true)
    const { error } = await supabase().from('projects').delete().eq('id', p.id)
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    setNote({ tone: 'success', text: 'প্রকল্প মুছে ফেলা হয়েছে।' })
    await reload()
  }

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

      <Card title={editing ? 'প্রকল্প সম্পাদনা' : 'নতুন প্রকল্প'} subtitle="পাতায় প্রকাশিত প্রকল্প সবার কাছে দেখা যাবে">
        <form className="form" onSubmit={save} key={editing?.id ?? 'new'}>
          <div className="form-grid">
            <Field label="প্রকল্পের নাম" required>
              <input name="title" defaultValue={editing?.title ?? ''} maxLength={120} required />
            </Field>
            <Field label="অবস্থা" required>
              <select name="status" defaultValue={editing?.status ?? 'ongoing'}>
                <option value="ongoing">চলমান</option>
                <option value="planned">পরিকল্পিত</option>
                <option value="completed">সম্পন্ন</option>
              </select>
            </Field>
          </div>
          <Field label="সংক্ষিপ্ত বিবরণ" hint="তালিকায় দেখানো হবে">
            <input name="summary" defaultValue={editing?.summary ?? ''} maxLength={300} />
          </Field>
          <Field label="বিস্তারিত">
            <textarea name="description" defaultValue={editing?.description ?? ''} rows={4} maxLength={3000} />
          </Field>
          <div className="form-grid-3">
            <Field label="বাজেট (৳)">
              <input name="budget" type="number" min={0} step={1} defaultValue={editing?.budget ?? ''} />
            </Field>
            <Field label="শুরুর তারিখ">
              <input name="start_on" type="date" defaultValue={editing?.start_on ?? todayISO()} />
            </Field>
            <Field label="সমাপ্তির তারিখ">
              <input name="end_on" type="date" defaultValue={editing?.end_on ?? ''} />
            </Field>
          </div>
          <label className="check">
            <input type="checkbox" name="published" defaultChecked={editing?.published ?? true} />
            ওয়েবসাইটে প্রকাশ করুন
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <BusyLabel busy={busy} idle={editing ? 'পরিবর্তন সংরক্ষণ' : 'প্রকল্প যোগ করুন'} pending="সংরক্ষণ হচ্ছে…" />
            </button>
            {editing && (
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>নতুন হিসেবে লিখুন</button>
            )}
          </div>
        </form>
      </Card>

      <Card title="প্রকল্পের তালিকা">
        {data.projects.length === 0 ? (
          <Empty>এখনো কোনো প্রকল্প নেই।</Empty>
        ) : (
          <Table head={['প্রকল্প', 'অবস্থা', 'বাজেট', 'শুরু', 'প্রকাশ', '']} minWidth={760}>
            {data.projects.map((p) => {
              const status = PROJECT_STATUS[p.status]
              return (
                <tr key={p.id} className={p.published ? undefined : 'is-muted'}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{p.title}</div>
                    <div className="small muted">{p.summary || '—'}</div>
                  </td>
                  <td><Badge tone={status.tone}>{status.label}</Badge></td>
                  <td className="num">{p.budget ? tk(p.budget) : '—'}</td>
                  <td>{dateShort(p.start_on)}</td>
                  <td>{p.published ? <Badge tone="green">প্রকাশিত</Badge> : <Badge>লুকানো</Badge>}</td>
                  <td className="right">
                    <button type="button" className="btn btn-outline btn-xs" onClick={() => setEditing(p)}>সম্পাদনা</button>
                    <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void togglePublish(p)}>
                      {p.published ? 'লুকান' : 'প্রকাশ'}
                    </button>
                    <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void remove(p)}>মুছুন</button>
                  </td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>
    </div>
  )
}

export function DocumentsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note>(null)

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const title = String(formData.get('title') || '').trim()
    const url = String(formData.get('url') || '').trim()
    if (!title || !url) {
      setNote({ tone: 'error', text: 'নথির নাম ও লিংক দিন।' })
      return
    }
    if (!isHttpUrl(url)) {
      setNote({ tone: 'error', text: 'লিংক http:// বা https:// দিয়ে শুরু হতে হবে।' })
      return
    }
    setBusy(true)
    setNote(null)
    const { error } = await supabase().from('documents').insert({
      title,
      category: String(formData.get('category') || '').trim() || null,
      url,
      note: String(formData.get('note') || '').trim() || null,
      published: formData.get('published') === 'on',
    })
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    form.reset()
    setNote({ tone: 'success', text: 'নথি প্রকাশ করা হয়েছে।' })
    await reload()
  }

  async function remove(doc: DocumentItem) {
    if (!window.confirm(`“${doc.title}” নথিটি মুছে ফেলবেন?`)) return
    setBusy(true)
    const { error } = await supabase().from('documents').delete().eq('id', doc.id)
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    setNote({ tone: 'success', text: 'নথি মুছে ফেলা হয়েছে।' })
    await reload()
  }

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

      <Card title="নতুন নথি" subtitle="Google Drive বা অন্য যেকোনো পাবলিক লিংক দিন">
        <form className="form" onSubmit={add}>
          <div className="form-grid">
            <Field label="নথির নাম" required>
              <input name="title" maxLength={150} placeholder="যেমন: সমিতির গঠনতন্ত্র ২০২৬" required />
            </Field>
            <Field label="শ্রেণি" hint="যেমন: গঠনতন্ত্র, নীতিমালা, প্রতিবেদন">
              <input name="category" maxLength={60} list="doc-categories" placeholder="গঠনতন্ত্র" />
              <datalist id="doc-categories">
                <option value="গঠনতন্ত্র" />
                <option value="নীতিমালা" />
                <option value="সভার কার্যবিবরণী" />
                <option value="আর্থিক প্রতিবেদন" />
                <option value="অন্যান্য" />
              </datalist>
            </Field>
          </div>
          <Field label="লিংক" required hint="https:// দিয়ে শুরু">
            <input name="url" type="url" maxLength={500} placeholder="https://drive.google.com/…" required />
          </Field>
          <Field label="সংক্ষিপ্ত টীকা">
            <input name="note" maxLength={200} />
          </Field>
          <label className="check">
            <input type="checkbox" name="published" defaultChecked />
            ওয়েবসাইটে প্রকাশ করুন
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <BusyLabel busy={busy} idle="নথি যোগ করুন" pending="সংরক্ষণ হচ্ছে…" />
            </button>
          </div>
        </form>
      </Card>

      <Card title="প্রকাশিত নথি">
        {data.documents.length === 0 ? (
          <Empty>এখনো কোনো নথি নেই।</Empty>
        ) : (
          <Table head={['নথি', 'শ্রেণি', 'প্রকাশ', 'তারিখ', '']} minWidth={720}>
            {data.documents.map((doc) => (
              <tr key={doc.id} className={doc.published ? undefined : 'is-muted'}>
                <td>
                  <a href={doc.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>{doc.title}</a>
                  {doc.note && <div className="small muted">{doc.note}</div>}
                </td>
                <td>{doc.category || '—'}</td>
                <td>{doc.published ? <Badge tone="green">প্রকাশিত</Badge> : <Badge>লুকানো</Badge>}</td>
                <td>{timestampDateShort(doc.created_at)}</td>
                <td className="right">
                  <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void remove(doc)}>মুছুন</button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  )
}

export function AnnouncementsTab({ data, reload }: { data: AdminData; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note>(null)

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const title = String(formData.get('title') || '').trim()
    const body = String(formData.get('body') || '').trim()
    if (!title || !body) {
      setNote({ tone: 'error', text: 'শিরোনাম ও বিবরণ দুটোই লিখুন।' })
      return
    }
    setBusy(true)
    setNote(null)
    const { error } = await supabase().from('announcements').insert({
      title,
      body,
      pinned: formData.get('pinned') === 'on',
      published: true,
    })
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    form.reset()
    setNote({ tone: 'success', text: 'ঘোষণা প্রকাশ করা হয়েছে।' })
    await reload()
  }

  async function remove(id: number) {
    if (!window.confirm('এই ঘোষণাটি মুছে ফেলবেন?')) return
    setBusy(true)
    const { error } = await supabase().from('announcements').delete().eq('id', id)
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    setNote({ tone: 'success', text: 'ঘোষণা মুছে ফেলা হয়েছে।' })
    await reload()
  }

  async function togglePin(id: number, pinned: boolean) {
    setBusy(true)
    const { error } = await supabase().from('announcements').update({ pinned: !pinned }).eq('id', id)
    setBusy(false)
    if (error) return setNote({ tone: 'error', text: error.message })
    await reload()
  }

  return (
    <div className="stack">
      {note && <Notice tone={note.tone === 'success' ? 'success' : 'error'}>{note.text}</Notice>}

      <Card title="নতুন ঘোষণা" subtitle="ওয়েবসাইটের হোম ও ঘোষণা পাতায় দেখা যাবে">
        <form className="form" onSubmit={add}>
          <Field label="শিরোনাম" required>
            <input name="title" maxLength={150} required />
          </Field>
          <Field label="বিবরণ" required>
            <textarea name="body" rows={4} maxLength={3000} required />
          </Field>
          <label className="check">
            <input type="checkbox" name="pinned" />
            গুরুত্বপূর্ণ হিসেবে উপরে রাখুন
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <BusyLabel busy={busy} idle="ঘোষণা প্রকাশ করুন" pending="প্রকাশ হচ্ছে…" />
            </button>
          </div>
        </form>
      </Card>

      <Card title="ঘোষণার তালিকা">
        {data.announcements.length === 0 ? (
          <Empty>এখনো কোনো ঘোষণা নেই।</Empty>
        ) : (
          <Table head={['শিরোনাম', 'তারিখ', 'অবস্থা', '']} minWidth={680}>
            {data.announcements.map((a) => (
              <tr key={a.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{a.title}</div>
                  <div className="small muted" style={{ maxWidth: 480 }}>{a.body}</div>
                </td>
                <td>{timestampDateLabel(a.created_at)}</td>
                <td>
                  {a.pinned ? <Badge tone="gold">গুরুত্বপূর্ণ</Badge> : <Badge tone="green">প্রকাশিত</Badge>}
                </td>
                <td className="right">
                  <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void togglePin(a.id, a.pinned)}>
                    {a.pinned ? 'পিন সরান' : 'পিন করুন'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void remove(a.id)}>মুছুন</button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  )
}

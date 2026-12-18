'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Field, Notice } from '@/components/ui'
import { useAuth } from '@/components/auth-provider'

type MemberLike = { id: string; name: string; phone: string | null }

export function OpinionForm({ member, onSent }: { member?: MemberLike | null; onSent?: () => void }) {
  const { member: authMember } = useAuth()
  const me = member ?? authMember
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')

  // লগইন তথ্য পরে আসে, তাই সদস্যের নাম/মোবাইল এলে ফর্মে বসিয়ে দিই
  useEffect(() => {
    if (!me) return
    setName((current) => current || me.name)
    setPhone((current) => current || (me.phone ?? ''))
  }, [me])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    if (String(data.get('website') || '')) return // স্প্যাম ফাঁদ
    const trimmedName = name.trim()
    const body = String(data.get('body') || '').trim()
    if (trimmedName.length < 2) return setError('নাম লিখুন।')
    if (body.length < 10) return setError('অন্তত ১০ অক্ষরের বার্তা লিখুন।')

    setBusy(true)
    setError('')
    const { error: insertError } = await supabase().from('opinions').insert({
      member_id: me?.id ?? null,
      name: trimmedName,
      phone: phone.trim() || null,
      subject: String(data.get('subject') || '').trim() || null,
      body,
    })
    setBusy(false)
    if (insertError) {
      setError('বার্তা পাঠানো যায়নি। একটু পরে আবার চেষ্টা করুন।')
      return
    }
    setDone(true)
    onSent?.()
  }

  if (done) {
    return (
      <Notice tone="success" title="ধন্যবাদ!">
        আপনার মতামত/প্রশ্ন সমিতির কাছে পৌঁছেছে। অ্যাডমিন উত্তর দিলে সদস্য প্যানেলে দেখতে পাবেন।
        <div style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setDone(false)}>
            আরেকটি বার্তা পাঠান
          </button>
        </div>
      </Notice>
    )
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="form-grid">
        <Field label="আপনার নাম" required>
          <input
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
            placeholder="পূর্ণ নাম"
          />
        </Field>
        <Field label="মোবাইল নম্বর" hint="ঐচ্ছিক, উত্তর দেওয়ার জন্য">
          <input
            name="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={15}
            placeholder="01XXXXXXXXX"
          />
        </Field>
      </div>
      <Field label="বিষয়">
        <input name="subject" maxLength={120} placeholder="যেমন: সঞ্চয় সংক্রান্ত প্রশ্ন" />
      </Field>
      <Field label="আপনার বার্তা" required>
        <textarea name="body" required rows={4} maxLength={2000} placeholder="মতামত, পরামর্শ বা প্রশ্ন লিখুন…" />
      </Field>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="honeypot" aria-hidden />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'পাঠানো হচ্ছে…' : 'বার্তা পাঠান'}
        </button>
      </div>
    </form>
  )
}

'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { AuthWait } from '@/components/auth-wait'
import { BusyLabel } from '@/components/brand-loader'
import { Field, Notice } from '@/components/ui'
import { SITE_NAME, SITE_TAGLINE, MIN_PASSWORD_LENGTH } from '@/lib/constants'
import { bn } from '@/lib/format'
import { passwordIssue } from '@/lib/password'
import { normalizeBdPhone } from '@/lib/phone'

type CheckReply = { eligible?: boolean; name?: string; message?: string; error?: string }
type SignupReply = { error?: string; message?: string; login_status?: string }

export default function SignupPage() {
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [checking, setChecking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  async function checkPhone() {
    const normalized = normalizeBdPhone(phone)
    setUnlocked(false)
    setName('')
    setError('')
    if (!normalized) {
      if (phone.trim()) setError('সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন (যেমন 01712345678)।')
      return
    }
    setChecking(true)
    const started = Date.now()
    try {
      const res = await fetch('/api/auth/check-phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalized }),
      })
      const reply = (await res.json()) as CheckReply
      const wait = Math.max(0, 700 - (Date.now() - started))
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
      if (!reply.eligible) {
        setError(reply.message || reply.error || 'এই নম্বরে সাইন আপ করা যাবে না।')
        return
      }
      setName(reply.name || '')
      setUnlocked(true)
    } catch {
      setError('নম্বর যাচাই করা যায়নি। একটু পরে চেষ্টা করুন।')
    } finally {
      setChecking(false)
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!unlocked) {
      await checkPhone()
      return
    }
    const issue = passwordIssue(password)
    if (issue) {
      setError(issue)
      return
    }
    if (password !== confirm) {
      setError('দুইবার লেখা পাসওয়ার্ড মেলেনি।')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password, confirm }),
      })
      const reply = (await res.json()) as SignupReply
      if (!res.ok) {
        setError(reply.error || 'সাইন আপ হয়নি।')
        return
      }
      setDone(reply.message || 'আপনার আইডি অনুমোদনের জন্য অ্যাডমিনের কাছে পাঠানো হয়েছে')
    } catch {
      setError('সার্ভারের সঙ্গে সংযোগ ব্যর্থ হয়েছে।')
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h1 className="auth-title">সাইন আপ জমা হয়েছে</h1>
          <Notice tone="success">{done}</Notice>
          <div className="auth-help">
            <Link href="/login">লগইন পাতায় যান</Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <Image src="/logo.jpg" alt="" width={56} height={56} />
          <div>
            <strong>{SITE_NAME}</strong>
            <span>{SITE_TAGLINE}</span>
          </div>
        </div>

        <h1 className="auth-title">সাইন আপ</h1>
        <p className="auth-sub">শুধু সমিতির সদস্য তালিকার মোবাইল নম্বর দিয়ে অ্যাকাউন্ট খোলা যায়</p>

        <form className="form" onSubmit={submit}>
          <Field label="মোবাইল নম্বর" required>
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                setUnlocked(false)
                setName('')
              }}
              onBlur={() => void checkPhone()}
              required
            />
          </Field>

          {checking ? (
            <AuthWait label="নম্বর যাচাই করা হচ্ছে…" />
          ) : (
            <div className={unlocked ? 'auth-reveal' : undefined}>
              <Field label="নাম" hint={unlocked ? 'সদস্য তালিকা থেকে নেওয়া' : 'নম্বর মিললে নাম দেখা যাবে'}>
                <input name="name" value={name} disabled readOnly placeholder="নম্বর যাচাইয়ের পর নাম আসবে" />
              </Field>

              <Field label="পাসওয়ার্ড" required hint={`অন্তত ${bn(MIN_PASSWORD_LENGTH)} অক্ষর, অক্ষর ও সংখ্যাসহ`}>
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={!unlocked}
                  required={unlocked}
                />
              </Field>

              <Field label="পাসওয়ার্ড আবার লিখুন" required>
                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  disabled={!unlocked}
                  required={unlocked}
                />
              </Field>
            </div>
          )}

          {busy && <AuthWait label="সাইন আপ জমা হচ্ছে…" />}
          {error && <div className="auth-reveal"><Notice tone="error">{error}</Notice></div>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy || checking}>
            <BusyLabel
              busy={busy}
              idle={checking ? 'নম্বর যাচাই করুন' : unlocked ? 'সাইন আপ করুন' : 'নম্বর যাচাই করুন'}
              pending="জমা হচ্ছে…"
            />
          </button>
        </form>

        <div className="auth-help">
          অ্যাকাউন্ট আছে? <Link href="/login">লগইন</Link>
        </div>
      </div>
    </div>
  )
}

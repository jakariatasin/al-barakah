'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth-provider'
import { AuthWait } from '@/components/auth-wait'
import { BusyLabel } from '@/components/brand-loader'
import { Field, Notice } from '@/components/ui'
import { SITE_NAME, SITE_TAGLINE } from '@/lib/constants'
import { supabaseReady } from '@/lib/supabase'

export default function LoginPage() {
  const { ready, session, member, memberLoading, memberError, signIn, signOut } = useAuth()
  const router = useRouter()
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (!ready || !session || memberLoading) return
    if (!member) return
    if (member.login_status === 'pending' || member.login_status === 'rejected') {
      router.replace('/pending')
      return
    }
    if (member.login_status === 'approved' && member.active) {
      router.replace('/dashboard')
    }
  }, [ready, session, member, memberLoading, router])

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const result = await signIn(phone, password)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    if (result.pending) router.replace('/pending')
    else router.replace('/dashboard')
  }

  if (!ready) return <AuthWait label="প্রস্তুত হচ্ছে…" />
  if (session && memberLoading) return <AuthWait label="সদস্য তথ্য যাচাই হচ্ছে…" />
  if (session && !member) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h1 className="auth-title">সদস্য রেকর্ড পাওয়া যায়নি</h1>
          <p className="auth-sub">
            {memberError && memberError !== 'missing'
              ? 'সদস্য তথ্য আনা যায়নি। একটু পরে আবার চেষ্টা করুন।'
              : 'এই লগইনের সঙ্গে কোনো সদস্য রেকর্ড যুক্ত নেই। অ্যাডমিনের সঙ্গে যোগাযোগ করুন।'}
          </p>
          <button type="button" className="btn btn-primary" onClick={() => void signOut()}>
            লগআউট
          </button>
        </div>
      </div>
    )
  }
  if (session) return <AuthWait label="প্যানেলে পাঠানো হচ্ছে…" />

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

        <h1 className="auth-title">লগইন</h1>
        <p className="auth-sub">মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে প্রবেশ করুন</p>

        <form className="form" onSubmit={submit}>
          <Field label="মোবাইল নম্বর" required hint="০১XXXXXXXXX বা +৮৮০১… দুটোই চলবে">
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </Field>

          <div className="password-field">
            <Field label="পাসওয়ার্ড" required>
              <div className="password-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  placeholder="আপনার পাসওয়ার্ড"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                >
                  {showPassword ? 'লুকান' : 'দেখুন'}
                </button>
              </div>
            </Field>
          </div>

          {busy && <AuthWait label="প্রবেশ করা হচ্ছে…" />}
          {error && <Notice tone="error">{error}</Notice>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy || !supabaseReady}>
            <BusyLabel busy={busy} idle="লগইন করুন" pending="প্রবেশ করা হচ্ছে…" />
          </button>
        </form>

        <div className="auth-help">
          অ্যাকাউন্ট নেই? <Link href="/signup">সাইন আপ</Link>
        </div>
      </div>
    </div>
  )
}

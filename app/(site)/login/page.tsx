'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth-provider'
import { Field, Loading, Notice } from '@/components/ui'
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
    if (member?.is_admin) router.replace('/admin')
    else if (member) router.replace('/dashboard')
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
    router.replace(result.isAdmin ? '/admin' : '/dashboard')
  }

  if (!ready) return <Loading label="প্রস্তুত হচ্ছে…" />
  if (session && memberLoading) return <Loading label="সদস্য তথ্য যাচাই হচ্ছে…" />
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
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              আবার চেষ্টা করুন
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                await signOut()
              }}
            >
              লগআউট
            </button>
          </div>
        </div>
      </div>
    )
  }
  if (session) return <Loading label="প্যানেলে পাঠানো হচ্ছে…" />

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

        <h1 className="auth-title">সদস্য লগইন</h1>
        <p className="auth-sub">মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে প্রবেশ করুন</p>

        <form className="form" onSubmit={submit}>
          <Field label="মোবাইল নম্বর" required hint="যে নম্বর দিয়ে অ্যাকাউন্ট খোলা হয়েছে">
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              inputMode="numeric"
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

          {error && <Notice tone="error">{error}</Notice>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy || !supabaseReady}>
            {busy ? 'প্রবেশ করা হচ্ছে…' : 'লগইন করুন'}
          </button>
        </form>

        <div className="auth-help">
          পাসওয়ার্ড ভুলে গেলে বা অ্যাকাউন্ট না থাকলে সমিতির অ্যাডমিনের সঙ্গে যোগাযোগ করুন। <Link href="/contact">যোগাযোগের পাতা</Link>
        </div>
      </div>
    </div>
  )
}
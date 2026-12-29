'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth-provider'
import { Loading, Notice } from '@/components/ui'

export default function PendingPage() {
  const { ready, session, member, memberLoading, signOut } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!ready) return
    if (!session) {
      router.replace('/login')
      return
    }
    if (memberLoading) return
    if (member?.login_status === 'approved' && member.active) {
      router.replace('/dashboard')
    }
  }, [ready, session, member, memberLoading, router])

  if (!ready || (session && memberLoading && !member)) {
    return <Loading label="অনুমোদনের অবস্থা যাচাই হচ্ছে…" />
  }

  const rejected = member?.login_status === 'rejected'

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1 className="auth-title">{rejected ? 'সাইন আপ বাতিল হয়েছে' : 'অনুমোদনের অপেক্ষা'}</h1>
        <Notice tone={rejected ? 'error' : 'warn'}>
          {rejected
            ? 'আপনার সাইন আপ অ্যাডমিন বাতিল করেছেন। প্রয়োজনে আবার সাইন আপ করুন অথবা অ্যাডমিনের সঙ্গে যোগাযোগ করুন।'
            : 'আপনার আইডি অনুমোদনের জন্য অ্যাডমিনের কাছে পাঠানো হয়েছে'}
        </Notice>
        <button
          type="button"
          className="btn btn-outline btn-block"
          onClick={async () => {
            await signOut()
            router.replace('/login')
          }}
        >
          লগআউট
        </button>
      </div>
    </div>
  )
}

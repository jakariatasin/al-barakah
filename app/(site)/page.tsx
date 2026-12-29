'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useAuth } from '@/components/auth-provider'
import { AssociationOverview } from '@/components/association-overview'
import { Loading } from '@/components/ui'
import { SITE_NAME } from '@/lib/constants'

export default function HomePage() {
  const { ready, session } = useAuth()

  if (!ready) return <Loading label="প্রস্তুত হচ্ছে…" />

  if (session) {
    return (
      <div className="page">
        <div>
          <h1 className="page-title">সমিতির তথ্য</h1>
          <p className="page-sub">প্রকল্প, ঘোষণা ও সমিতির সংক্ষিপ্ত চিত্র</p>
        </div>
        <AssociationOverview />
      </div>
    )
  }

  return (
    <div className="page">
      <section className="hero">
        <div>
          <span className="eyebrow">স্বাগতম</span>
          <h1 className="hero-title">{SITE_NAME}</h1>
          <p className="hero-sub">সদস্য বা অ্যাডমিন হিসেবে প্রবেশ করুন।</p>
          <div className="hero-actions">
            <Link href="/login" className="btn btn-green">সদস্য লগইন</Link>
            <Link href="/admin/login" className="btn btn-outline">অ্যাডমিন লগইন</Link>
          </div>
        </div>
        <div className="hero-logo">
          <Image
            src="/albarakahwelfare.png"
            alt="আল-বারাকাহ ওয়েলফেয়ার অ্যাসোসিয়েশনের লোগো"
            width={280}
            height={280}
            priority
          />
        </div>
      </section>
    </div>
  )
}

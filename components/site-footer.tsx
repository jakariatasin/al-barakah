'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useAuth } from '@/components/auth-provider'
import { SITE_NAME, SITE_TAGLINE } from '@/lib/constants'

export function SiteFooter() {
  const { session, member } = useAuth()
  const approved = Boolean(session && member?.login_status === 'approved' && member.active)

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <Image src="/logo.jpg" alt="" width={52} height={52} />
          <div>
            <strong>{SITE_NAME}</strong>
            <p>{SITE_TAGLINE}</p>
          </div>
        </div>
        <nav className="footer-links" aria-label="ফুটার মেনু">
          <Link href="/about">আমাদের সম্পর্কে</Link>
          {approved ? (
            <>
              <Link href="/projects">প্রকল্প</Link>
              <Link href="/documents">নথিপত্র</Link>
              <Link href="/notices">ঘোষণা</Link>
            </>
          ) : null}
          <Link href="/contact">যোগাযোগ</Link>
        </nav>
        <p className="footer-note" suppressHydrationWarning>
          © ২০২৬ {SITE_NAME}। সর্বস্বত্ব সংরক্ষিত।
        </p>
      </div>
    </footer>
  )
}

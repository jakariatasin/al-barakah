'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth-provider'
import { SITE_NAME, SITE_TAGLINE } from '@/lib/constants'

const NAV = [
  { href: '/', label: 'হোম' },
  { href: '/about', label: 'আমাদের সম্পর্কে' },
  { href: '/projects', label: 'প্রকল্প' },
  { href: '/documents', label: 'নথিপত্র' },
  { href: '/notices', label: 'ঘোষণা' },
  { href: '/contact', label: 'যোগাযোগ' },
]

export function SiteHeader() {
  const pathname = usePathname()
  const router = useRouter()
  const { session, member, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [brandLoaded, setBrandLoaded] = useState(false)

  useEffect(() => {
    setOpen(false)
    setBrandLoaded(true)
  }, [pathname])

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href)

  const brandName = brandLoaded ? SITE_NAME : ''
  const brandTagline = brandLoaded ? SITE_TAGLINE : ''

  return (
    <header className="topbar">
      <div className="container navwrap">
        <Link href="/" className="brand" aria-label={SITE_NAME}>
          <img src="/albarakahwelfare.png" alt="আল-বারাকাহ ওয়েলফেয়ার অ্যাসোসিয়েশনের লোগো" width={50} height={50} />
          <span className="brandname" suppressHydrationWarning>
            {brandName}
            <small>{brandTagline}</small>
          </span>
        </Link>

        <button
          type="button"
          className="nav-toggle"
          aria-label="মেনু খুলুন"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span aria-hidden>{open ? '✕' : '☰'}</span>
        </button>

        <div className={open ? 'navtools open' : 'navtools'}>
          <nav className="nav" aria-label="প্রধান মেনু">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={isActive(item.href) ? 'nav-link active' : 'nav-link'}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="nav-actions">
            {session ? (
              <>
                <Link href={member?.is_admin ? '/admin' : '/dashboard'} className="btn btn-outline btn-sm">
                  {member?.is_admin ? 'অ্যাডমিন প্যানেল' : 'আমার প্যানেল'}
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={async () => {
                    await signOut()
                    router.push('/')
                  }}
                >
                  লগআউট
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="btn btn-outline btn-sm">সদস্য লগইন</Link>
                <Link href="/login" className="btn btn-primary btn-sm">অ্যাডমিন</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth-provider'
import { SITE_NAME, SITE_TAGLINE } from '@/lib/constants'
import { Menu, X } from 'lucide-react'
import { Icon } from '@/components/icon'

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

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href)

  return (
    <header className="topbar">
      <div className="container navwrap">
        <Link href="/" className="brand" aria-label={SITE_NAME}>
          <Image
            src="/albarakahwelfare.png"
            alt="আল-বারাকাহ ওয়েলফেয়ার অ্যাসোসিয়েশনের লোগো"
            width={50}
            height={50}
            priority
          />
          <span className="brandname">
            {SITE_NAME}
            <small>{SITE_TAGLINE}</small>
          </span>
        </Link>

        <button
          type="button"
          className="nav-toggle"
          aria-label={open ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon icon={open ? X : Menu} size={20} />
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
                <Link href={member?.is_admin && member.active ? '/admin' : '/dashboard'} className="btn btn-outline btn-sm">
                  {member?.is_admin && member.active ? 'অ্যাডমিন প্যানেল' : 'আমার প্যানেল'}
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
                <Link href="/admin/login" className="btn btn-primary btn-sm">অ্যাডমিন</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

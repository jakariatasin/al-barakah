'use client'

import { SITE_NAME } from '@/lib/constants'

export type LoaderSize = 'sm' | 'md' | 'lg' | 'splash'

export function BrandLoader({
  label = 'লোড হচ্ছে…',
  size = 'md',
}: {
  label?: string
  size?: LoaderSize
}) {
  const mark = (
    <div className={`auth-wait-mark auth-wait-mark-${size}`} aria-hidden="true">
      <svg viewBox="0 0 72 72" width="72" height="72">
        <circle className="auth-wait-track" cx="36" cy="36" r="28" />
        <circle className="auth-wait-ring" cx="36" cy="36" r="28" />
        <path
          className="auth-wait-crescent"
          d="M42.5 20.5c-8.2 1.4-14.2 8.4-14.2 16.8 0 8.3 5.9 15.3 14 16.8-2.4 1.2-5.1 1.9-8 1.9-9.4 0-17-7.6-17-17s7.6-17 17-17c2.9 0 5.6.7 8.2 1.5z"
        />
      </svg>
      {size !== 'sm' ? (
        <span className="auth-wait-dots">
          <i />
          <i />
          <i />
        </span>
      ) : null}
    </div>
  )

  if (size === 'splash') {
    return (
      <div className="boot-splash" role="status" aria-live="polite" aria-busy="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.jpg" alt="" width={72} height={72} />
        {mark}
        <p className="auth-wait-label">{label}</p>
        <p className="boot-splash-name">{SITE_NAME}</p>
      </div>
    )
  }

  return (
    <div className={`auth-wait auth-wait-${size}`} role="status" aria-live="polite" aria-busy="true">
      {mark}
      {size === 'sm' ? <span className="sr-only">{label}</span> : <p className="auth-wait-label">{label}</p>}
    </div>
  )
}

export function BusyLabel({ busy, idle, pending }: { busy: boolean; idle: string; pending: string }) {
  if (!busy) return <>{idle}</>
  return (
    <span className="btn-busy">
      <BrandLoader size="sm" label={pending} />
      <span>{pending}</span>
    </span>
  )
}

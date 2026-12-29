'use client'

import { useEffect, useState } from 'react'
import { BrandLoader } from '@/components/brand-loader'

export function BootSplash() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>('show')

  useEffect(() => {
    setPhase('fade')
    const hide = window.setTimeout(() => setPhase('gone'), 280)
    return () => window.clearTimeout(hide)
  }, [])

  if (phase === 'gone') return null

  return (
    <div className={phase === 'fade' ? 'boot-splash-wrap fade' : 'boot-splash-wrap'}>
      <BrandLoader size="splash" label="লোড হচ্ছে…" />
    </div>
  )
}

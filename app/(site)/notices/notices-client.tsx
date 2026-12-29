'use client'

import { useEffect, useState } from 'react'
import { Empty, Notice } from '@/components/ui'
import { BrandLoader } from '@/components/brand-loader'
import { RequireAuth } from '@/components/require-auth'
import { getMemberNotices } from '@/lib/member-content'
import { timestampDateLabel } from '@/lib/format'
import type { Announcement } from '@/lib/types'
import { Pin } from 'lucide-react'
import { Icon } from '@/components/icon'

export function NoticesClient() {
  return (
    <RequireAuth>
      <NoticesBody />
    </RequireAuth>
  )
}

function NoticesBody() {
  const [notices, setNotices] = useState<Announcement[]>([])
  const [error, setError] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    void getMemberNotices().then((result) => {
      if (!alive) return
      setNotices(result.data)
      setError(Boolean(result.error))
      setReady(true)
    })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="page page-narrow">
      <div>
        <h1 className="page-title">ঘোষণা ও নোটিশ</h1>
        <p className="page-sub">সমিতির গুরুত্বপূর্ণ তথ্য, সময়সূচি ও সিদ্ধান্ত</p>
      </div>

      {!ready ? (
        <BrandLoader size="md" label="ঘোষণা আনা হচ্ছে…" />
      ) : error ? (
        <Notice tone="warn" title="ঘোষণা আনা যায়নি">একটু পরে আবার চেষ্টা করুন।</Notice>
      ) : notices.length === 0 ? (
        <Empty>এখনো কোনো ঘোষণা প্রকাশ করা হয়নি।</Empty>
      ) : (
        <div className="notice-list">
          {notices.map((n) => (
            <article key={n.id} className={n.pinned ? 'notice-card pinned' : 'notice-card'}>
              <div className="meta">
                {timestampDateLabel(n.created_at)}
                {n.pinned ? (
                  <span className="pin-label">
                    {' · '}
                    <Icon icon={Pin} size={14} />
                    গুরুত্বপূর্ণ
                  </span>
                ) : null}
              </div>
              <h2 style={{ fontSize: 18 }}>{n.title}</h2>
              <p style={{ marginTop: 8 }}>{n.body}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

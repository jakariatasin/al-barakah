import type { Metadata } from 'next'
import { Empty, Notice } from '@/components/ui'
import { getNotices } from '@/lib/content'
import { timestampDateLabel } from '@/lib/format'
import { Pin } from 'lucide-react'
import { Icon } from '@/components/icon'

export const revalidate = 60

export const metadata: Metadata = { title: 'ঘোষণা' }

export default async function NoticesPage() {
  const notices = await getNotices()

  return (
    <div className="page page-narrow">
      <div>
        <h1 className="page-title">ঘোষণা ও নোটিশ</h1>
        <p className="page-sub">সমিতির গুরুত্বপূর্ণ তথ্য, সময়সূচি ও সিদ্ধান্ত</p>
      </div>

      {notices.error ? (
        <Notice tone="warn" title="ঘোষণা আনা যায়নি">একটু পরে আবার চেষ্টা করুন।</Notice>
      ) : notices.data.length === 0 ? (
        <Empty>এখনো কোনো ঘোষণা প্রকাশ করা হয়নি।</Empty>
      ) : (
        <div className="notice-list">
          {notices.data.map((n) => (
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

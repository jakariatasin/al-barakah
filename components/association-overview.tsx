'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { BrandLoader } from '@/components/brand-loader'
import { Badge, Card, Empty, Notice, SectionHead, Stat } from '@/components/ui'
import { PROJECT_STATUS } from '@/lib/labels'
import { getMemberNotices, getMemberProjects, getMemberStats } from '@/lib/member-content'
import { EMPTY_STATS } from '@/lib/content'
import { dateLabel, num, timestampDateLabel, tk } from '@/lib/format'
import type { Announcement, Project, PublicStats } from '@/lib/types'
import { HeartHandshake, PiggyBank, Pin, TrendingUp, Users, Wallet } from 'lucide-react'
import { Icon } from '@/components/icon'

const FEATURES = [
  {
    icon: PiggyBank,
    title: 'নিয়মিত সঞ্চয়',
    text: 'সদস্যদের মাসিক সঞ্চয়, জমার ইতিহাস ও বকেয়ার হিসাব স্বচ্ছভাবে সংরক্ষণ করা হয়।',
    green: false,
  },
  {
    icon: TrendingUp,
    title: 'সম্মিলিত বিনিয়োগ',
    text: 'সমিতির নীতিমালা অনুযায়ী বিনিয়োগ আবেদন, অনুমোদন ও কিস্তি ব্যবস্থাপনা।',
    green: true,
  },
  {
    icon: HeartHandshake,
    title: 'কল্যাণমূলক উদ্যোগ',
    text: 'সদস্য ও সমাজের কল্যাণে পরিকল্পিত প্রকল্প গ্রহণ ও বাস্তবায়ন।',
    green: false,
  },
]

export function AssociationOverview() {
  const [stats, setStats] = useState<PublicStats>(EMPTY_STATS)
  const [projects, setProjects] = useState<Project[]>([])
  const [notices, setNotices] = useState<Announcement[]>([])
  const [statsError, setStatsError] = useState(false)
  const [projectsError, setProjectsError] = useState(false)
  const [noticesError, setNoticesError] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    void Promise.all([getMemberStats(), getMemberProjects(3), getMemberNotices(3)]).then(
      ([statsResult, projectsResult, noticesResult]) => {
        if (!alive) return
        setStats(statsResult.data)
        setStatsError(Boolean(statsResult.error))
        setProjects(projectsResult.data)
        setProjectsError(Boolean(projectsResult.error))
        setNotices(noticesResult.data)
        setNoticesError(Boolean(noticesResult.error))
        setReady(true)
      },
    )
    return () => {
      alive = false
    }
  }, [])

  if (!ready) return <BrandLoader size="md" label="সমিতির তথ্য আনা হচ্ছে…" />

  return (
    <div className="stack">
      <section className="section">
        <SectionHead
          title="সমিতির সংক্ষিপ্ত চিত্র"
          subtitle="সদস্য প্যানেল থেকে সরাসরি হিসাব থেকে সংগৃহীত সর্বশেষ তথ্য"
        />
        {statsError ? (
          <Notice tone="warn" title="হিসাব এখন দেখানো যাচ্ছে না">
            সমিতির সর্বশেষ পরিসংখ্যান আনা যায়নি। একটু পরে আবার দেখুন।
          </Notice>
        ) : (
          <div className="grid-4">
            <Stat label="মোট সদস্য" value={`${num(stats.members)} জন`} hint="সক্রিয় সদস্য" tone="navy" icon={<Icon icon={Users} />} />
            <Stat label="মোট সঞ্চয়" value={tk(stats.savings)} hint="সব ধরনের জমা" tone="green" icon={<Icon icon={PiggyBank} />} />
            <Stat label="প্রকাশিত প্রকল্প" value={`${num(stats.projects)}টি`} hint="চলমান ও পরিকল্পিত" tone="blue" icon={<Icon icon={TrendingUp} />} />
            <Stat label="তহবিলের স্থিতি" value={tk(stats.fund)} hint="আয় বাদে ব্যয়" tone="amber" icon={<Icon icon={Wallet} />} />
          </div>
        )}
      </section>

      <section className="section">
        <SectionHead title="আমাদের কার্যক্রম" subtitle="সঞ্চয়, বিনিয়োগ ও কল্যাণ — তিন স্তম্ভে সমিতির কার্যক্রম" />
        <div className="grid-3">
          {FEATURES.map((f) => (
            <Card key={f.title}>
              <div className={f.green ? 'feature-icon green' : 'feature-icon'}>
                <Icon icon={f.icon} size={20} />
              </div>
              <h3 className="card-title" style={{ marginBottom: 6 }}>{f.title}</h3>
              <p className="muted small" style={{ lineHeight: 1.7 }}>{f.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="section">
        <SectionHead
          title="আমাদের প্রকল্প"
          subtitle="সমিতির চলমান ও পরিকল্পিত উদ্যোগ"
          action={<Link href="/projects" className="btn btn-outline btn-sm">সব প্রকল্প</Link>}
        />
        {projectsError ? (
          <Notice tone="warn">প্রকল্পের তালিকা এখন আনা যায়নি।</Notice>
        ) : projects.length === 0 ? (
          <Empty>এখনো কোনো প্রকল্প প্রকাশ করা হয়নি।</Empty>
        ) : (
          <div className="grid-3">
            {projects.map((p) => {
              const status = PROJECT_STATUS[p.status]
              return (
                <Card key={p.id}>
                  <div className="row" style={{ alignItems: 'flex-start', marginBottom: 8 }}>
                    <h3 className="card-title">{p.title}</h3>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <p className="muted small" style={{ lineHeight: 1.7 }}>
                    {p.summary || p.description || 'বিস্তারিত শীঘ্রই প্রকাশ করা হবে।'}
                  </p>
                  <div className="project-meta">
                    {p.budget ? <span>বাজেট <b>{tk(p.budget)}</b></span> : null}
                    {p.start_on ? <span>শুরু <b>{dateLabel(p.start_on)}</b></span> : null}
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <section className="section">
        <SectionHead
          title="সাম্প্রতিক ঘোষণা"
          subtitle="সমিতির নোটিশ ও তথ্য"
          action={<Link href="/notices" className="btn btn-outline btn-sm">সব ঘোষণা</Link>}
        />
        {noticesError ? (
          <Notice tone="warn">ঘোষণা এখন আনা যায়নি।</Notice>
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
                <h3>{n.title}</h3>
                <p>{n.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="actions">
        <Link href="/documents" className="btn btn-outline">নথিপত্র দেখুন</Link>
      </div>
    </div>
  )
}

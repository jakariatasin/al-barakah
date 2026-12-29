import Image from 'next/image'
import Link from 'next/link'
import { Badge, Card, SectionHead, Stat, Empty, Notice } from '@/components/ui'
import { getNotices, getProjects, getStats, PROJECT_STATUS } from '@/lib/content'
import { dateLabel, num, timestampDateLabel, tk } from '@/lib/format'
import { SITE_MOTTO, SITE_NAME } from '@/lib/constants'
import { HeartHandshake, PiggyBank, Pin, TrendingUp, Users, Wallet } from 'lucide-react'
import { Icon } from '@/components/icon'

export const revalidate = 60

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

export default async function HomePage() {
  const [stats, projects, notices] = await Promise.all([
    getStats(),
    getProjects(3),
    getNotices(3),
  ])
  const statsUnavailable = Boolean(stats.error)
  const projectsUnavailable = Boolean(projects.error)
  const noticesUnavailable = Boolean(notices.error)

  return (
    <div className="page">
      <section className="hero">
        <div>
          <span className="eyebrow">স্বাগত
          </span>
          <h1 className="hero-title">
            একসঙ্গে গড়ি
            <br />
            কল্যাণময় আগামী
          </h1>
          <p className="hero-sub">
            {SITE_NAME} পারস্পরিক সহযোগিতা, সুশৃঙ্খল সঞ্চয় ও কল্যাণমূলক উদ্যোগের মাধ্যমে
            সদস্যদের সম্মিলিত অগ্রযাত্রায় কাজ করে। {SITE_MOTTO}।
          </p>
          <div className="hero-actions">
            <Link href="/login" className="btn btn-green">সদস্য প্যানেলে প্রবেশ</Link>
            <Link href="/about" className="btn btn-outline">সমিতি সম্পর্কে জানুন</Link>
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

      <section className="section">
        <SectionHead
          title="সমিতির সংক্ষিপ্ত চিত্র"
          subtitle="সদস্য প্যানেল থেকে সরাসরি হিসাব থেকে সংগৃহীত সর্বশেষ তথ্য"
        />
        {statsUnavailable ? (
          <Notice tone="warn" title="হিসাব এখন দেখানো যাচ্ছে না">
            সমিতির সর্বশেষ পরিসংখ্যান আনা যায়নি। একটু পরে আবার দেখুন।
          </Notice>
        ) : (
          <div className="grid-4">
            <Stat label="মোট সদস্য" value={`${num(stats.data.members)} জন`} hint="সক্রিয় সদস্য" tone="navy" icon={<Icon icon={Users} />} />
            <Stat label="মোট সঞ্চয়" value={tk(stats.data.savings)} hint="সব ধরনের জমা" tone="green" icon={<Icon icon={PiggyBank} />} />
            <Stat label="প্রকাশিত প্রকল্প" value={`${num(stats.data.projects)}টি`} hint="চলমান ও পরিকল্পিত" tone="blue" icon={<Icon icon={TrendingUp} />} />
            <Stat label="তহবিলের স্থিতি" value={tk(stats.data.fund)} hint="আয় বাদে ব্যয়" tone="amber" icon={<Icon icon={Wallet} />} />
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
        {projectsUnavailable ? (
          <Notice tone="warn">প্রকল্পের তালিকা এখন আনা যায়নি।</Notice>
        ) : projects.data.length === 0 ? (
          <Empty>এখনো কোনো প্রকল্প প্রকাশ করা হয়নি।</Empty>
        ) : (
          <div className="grid-3">
            {projects.data.map((p) => {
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
        {noticesUnavailable ? (
          <Notice tone="warn">ঘোষণা এখন আনা যায়নি।</Notice>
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
                <h3>{n.title}</h3>
                <p>{n.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <Link href="/about" className="banner-strip" aria-label="সমিতি সম্পর্কে জানুন">
        <Image src="/header.jpg" alt="আল-বারাকাহ ওয়েলফেয়ার অ্যাসোসিয়েশন" width={1200} height={360} />
      </Link>

      <section className="card card-soft">
        <div className="row" style={{ flexWrap: 'wrap', gap: 18 }}>
          <div>
            <h2 className="card-title">সদস্য হতে চান বা প্রশ্ন আছে?</h2>
            <p className="muted small" style={{ marginTop: 4 }}>
              সমিতির সদস্য হওয়া, সঞ্চয়ের নিয়ম বা অন্য যেকোনো বিষয়ে জানতে যোগাযোগ করুন।
            </p>
          </div>
          <div className="actions">
            <Link href="/contact" className="btn btn-primary">যোগাযোগ করুন</Link>
            <Link href="/documents" className="btn btn-outline">নথিপত্র দেখুন</Link>
          </div>
        </div>
      </section>
    </div>
  )
}

import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Card, SectionHead, Stat } from '@/components/ui'
import { getSettings, getStats } from '@/lib/content'
import { bn, num, tk } from '@/lib/format'
import { ANNUAL_MULTIPLIER, SITE_MOTTO, SITE_NAME, START_YEAR } from '@/lib/constants'

export const revalidate = 60

export const metadata: Metadata = { title: 'আমাদের সম্পর্কে' }

const GOALS = [
  'সদস্যদের মধ্যে নিয়মিত সঞ্চয়ের অভ্যাস গড়ে তোলা।',
  'পারস্পরিক সহযোগিতা, আস্থা ও ভ্রাতৃত্বের পরিবেশ তৈরি করা।',
  'স্বচ্ছতা ও জবাবদিহির সঙ্গে সমিতির অর্থ পরিচালনা করা।',
  'সম্মিলিত উদ্যোগে সদস্য ও সমাজের কল্যাণমূলক প্রকল্প বাস্তবায়ন করা।',
  'প্রয়োজনের সময়ে সদস্যদের পাশে দাঁড়ানোর ব্যবস্থা রাখা।',
]

const RULES = [
  {
    title: 'মাসিক সঞ্চয়',
    text: 'প্রতি মাসের ১৫ তারিখের মধ্যে নির্ধারিত হার অনুযায়ী সঞ্চয় জমা দিতে হয়। জমার হিসাব সদস্য প্যানেলে দেখা যায়।',
  },
  {
    title: 'বার্ষিক এককালীন',
    text: `প্রতি বছর ডিসেম্বরের মধ্যে মাসিক হারের ${bn(ANNUAL_MULTIPLIER)} গুণ এককালীন জমা দেওয়া হয়।`,
  },
  {
    title: 'স্বচ্ছ হিসাব',
    text: 'প্রতিটি জমা, বাতিল ও সংশোধনের রেকর্ড সংরক্ষিত থাকে; সদস্য নিজের পূর্ণ ইতিহাস দেখতে পারেন।',
  },
]

export default async function AboutPage() {
  const [stats, settings] = await Promise.all([getStats(), getSettings()])
  const statsUnavailable = Boolean(stats.error)

  return (
    <div className="page page-narrow">
      <div>
        <h1 className="page-title">আমাদের সম্পর্কে</h1>
        <p className="page-sub">{SITE_MOTTO}</p>
      </div>

      <Image
        src="/header.jpg"
        alt={SITE_NAME}
        width={1200}
        height={360}
        style={{ borderRadius: 18, border: '1px solid var(--line)', display: 'block', width: '100%', height: 'auto' }}
      />

      <Card>
        <div className="prose">
          <p>
            <strong>{SITE_NAME}</strong> পারস্পরিক সহযোগিতা, সুশৃঙ্খল সঞ্চয়, স্বচ্ছ আর্থিক
            ব্যবস্থাপনা এবং কল্যাণমূলক কর্মকাণ্ডকে সামনে রেখে পরিচালিত একটি অরাজনৈতিক,
            অলাভজনক সংগঠন। সমিতির যাত্রা শুরু {bn(START_YEAR)} সালে।
          </p>
          <p>
            সমিতির মূল লক্ষ্য সদস্যদের নিয়মিত সঞ্চয়কে একত্রিত করে পারস্পরিক কল্যাণ এবং
            ভবিষ্যৎ উন্নয়নের কাজে লাগানো। প্রতিটি সদস্যের জমা, বকেয়া ও হিসাব ডিজিটালভাবে
            সংরক্ষিত থাকে, ফলে সমিতির আর্থিক ব্যবস্থাপনা থাকে স্বচ্ছ ও যাচাইযোগ্য।
          </p>
        </div>
      </Card>

      <section className="grid-4">
        <Stat label="প্রতিষ্ঠা" value={bn(START_YEAR)} hint="যাত্রা শুরু" tone="navy" />
        <Stat label="সদস্য" value={statsUnavailable ? '—' : `${num(stats.data.members)} জন`} hint={statsUnavailable ? 'এখন আনা যায়নি' : 'সক্রিয়'} tone="green" />
        <Stat label="মোট সঞ্চয়" value={statsUnavailable ? '—' : tk(stats.data.savings)} hint={statsUnavailable ? 'এখন আনা যায়নি' : 'সংগৃহীত'} tone="blue" />
        <Stat label="প্রকল্প" value={statsUnavailable ? '—' : `${num(stats.data.projects)}টি`} hint={statsUnavailable ? 'এখন আনা যায়নি' : 'প্রকাশিত'} tone="amber" />
      </section>

      <section className="section">
        <SectionHead title="আমাদের লক্ষ্য" subtitle="কী কী অর্জন করতে চায় সমিতি" />
        <Card>
          <ul className="prose" style={{ paddingLeft: 22 }}>
            {GOALS.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </Card>
      </section>

      <section className="section">
        <SectionHead title="সঞ্চয়ের নিয়ম" subtitle="সদস্যদের জন্য প্রযোজ্য মূল নীতিমালা" />
        <div className="grid-3">
          {RULES.map((r, i) => (
            <Card key={r.title}>
              <div className="feature-icon" aria-hidden>{bn(i + 1)}</div>
              <h3 className="card-title" style={{ marginBottom: 6 }}>{r.title}</h3>
              <p className="muted small" style={{ lineHeight: 1.7 }}>{r.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <Card className="card-soft">
        <h2 className="card-title">যোগাযোগের ঠিকানা</h2>
        <dl className="kv" style={{ marginTop: 12 }}>
          <dt>সমিতি</dt>
          <dd>{settings.data.org_name || SITE_NAME}</dd>
          <dt>ঠিকানা</dt>
          <dd>{settings.data.address || 'শীঘ্রই যুক্ত করা হবে'}</dd>
          <dt>মোবাইল</dt>
          <dd>{settings.data.phone || 'শীঘ্রই যুক্ত করা হবে'}</dd>
          <dt>ইমেইল</dt>
          <dd>{settings.data.email || 'শীঘ্রই যুক্ত করা হবে'}</dd>
          {settings.data.tagline ? (
            <>
              <dt>স্লোগান</dt>
              <dd>{settings.data.tagline}</dd>
            </>
          ) : null}
          {settings.data.established ? (
            <>
              <dt>প্রতিষ্ঠা</dt>
              <dd>{settings.data.established}</dd>
            </>
          ) : null}
        </dl>
        <div className="actions" style={{ marginTop: 16 }}>
          <Link href="/contact" className="btn btn-primary">বার্তা পাঠান</Link>
          <Link href="/documents" className="btn btn-outline">নথিপত্র দেখুন</Link>
        </div>
      </Card>
    </div>
  )
}

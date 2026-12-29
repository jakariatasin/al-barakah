'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth-provider'
import { BrandLoader } from '@/components/brand-loader'
import { Loading, Notice, Tabs } from '@/components/ui'
import { loadAdminData, type AdminData } from '@/lib/admin-data'
import { OverviewTab } from '@/components/admin/overview'
import { DepositsTab } from '@/components/admin/deposits'
import { MembersTab } from '@/components/admin/members'
import { InvestmentsTab } from '@/components/admin/investments'
import { LedgerTab } from '@/components/admin/ledger'
import { AnnouncementsTab, DocumentsTab, ProjectsTab } from '@/components/admin/content'
import { OpinionsTab } from '@/components/admin/opinions'
import { ReportsTab } from '@/components/admin/reports'
import { AuditTab, SettingsTab } from '@/components/admin/system'
import { AssociationOverview } from '@/components/association-overview'
import { SignupsTab } from '@/components/admin/signups'
import { bn, num } from '@/lib/format'

export default function AdminPage() {
  const { ready, session, member, memberLoading, signOut } = useAuth()
  const router = useRouter()
  const [data, setData] = useState<AdminData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('overview')

  const reload = useCallback(async () => {
    setLoading(true)
    const result = await loadAdminData()
    setLoading(false)
    if (result.error || !result.data) {
      setError(result.error ?? 'তথ্য আনা যায়নি।')
      return
    }
    setError('')
    setData(result.data)
  }, [])

  useEffect(() => {
    if (!ready) return
    if (!session) {
      router.replace('/login')
      return
    }
    if (memberLoading) return
    if (!member) return
    if (member.login_status !== 'approved') {
      router.replace('/pending')
      return
    }
    if (!member.is_admin || !member.active || member.member_no !== 0) {
      router.replace('/dashboard')
      return
    }
    void reload()
  }, [ready, session, member, memberLoading, router, reload])

  if (!ready || (session && memberLoading && !member)) {
    return <Loading label="অনুমতি যাচাই হচ্ছে…" />
  }

  if (!session) return null

  if (!member) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h1 className="auth-title">সদস্য রেকর্ড নেই</h1>
          <p className="auth-sub">এই লগইনের সঙ্গে কোনো সদস্য রেকর্ড যুক্ত নেই।</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await signOut()
              router.push('/')
            }}
          >
            লগআউট
          </button>
        </div>
      </div>
    )
  }

  if (!member.is_admin || !member.active || member.member_no !== 0) {
    return (
      <Notice tone="warn" title="অনুমতি নেই">
        এই পাতা শুধু অ্যাডমিনের জন্য। <Link href="/dashboard">সদস্য প্যানেলে যান</Link>।
      </Notice>
    )
  }

  if (error) {
    return (
      <div className="stack">
        <Notice tone="error" title="তথ্য আনা যায়নি">{error}</Notice>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>আবার চেষ্টা করুন</button>
          <Link href="/dashboard" className="btn btn-outline">সদস্য প্যানেল</Link>
        </div>
      </div>
    )
  }

  if (!data) return <Loading label="অ্যাডমিন তথ্য আনা হচ্ছে…" />

  const pendingInvestments = data.investments.filter((i) => i.status === 'pending').length
  const newOpinions = data.opinions.filter((o) => o.status === 'new').length
  const pendingSignups = data.members.filter((m) => m.login_status === 'pending').length

  const tabs = [
    { id: 'overview', label: 'সারসংক্ষেপ' },
    { id: 'association', label: 'সমিতির তথ্য' },
    { id: 'deposits', label: 'জমা' },
    { id: 'members', label: 'সদস্য' },
    { id: 'signups', label: 'সাইন আপ', badge: pendingSignups },
    { id: 'investments', label: 'বিনিয়োগ', badge: pendingInvestments },
    { id: 'ledger', label: 'আয়-ব্যয়' },
    { id: 'projects', label: 'প্রকল্প' },
    { id: 'documents', label: 'নথিপত্র' },
    { id: 'announcements', label: 'ঘোষণা' },
    { id: 'opinions', label: 'মতামত', badge: newOpinions },
    { id: 'reports', label: 'রিপোর্ট' },
    { id: 'audit', label: 'লগ' },
    { id: 'settings', label: 'সেটিংস' },
  ]

  return (
    <div className="dash-wrap">
      <div className="dash-head">
        <div>
          <h1 className="dash-title">অ্যাডমিন প্যানেল</h1>
          <p className="dash-sub">
            {member.name} · সদস্য নং {bn(member.member_no)} · {num(data.members.length)} জন সদস্য
          </p>
        </div>
        <div className="actions">
          {loading && <BrandLoader size="sm" label="হালনাগাদ হচ্ছে…" />}
          <Link href="/dashboard" className="btn btn-outline btn-sm">আমার প্যানেল</Link>
          <Link href="/" className="btn btn-ghost btn-sm">ওয়েবসাইট</Link>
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
        </div>
      </div>

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'overview' && <OverviewTab data={data} onTab={setTab} />}
      {tab === 'association' && <AssociationOverview />}
      {tab === 'deposits' && <DepositsTab data={data} reload={reload} />}
      {tab === 'members' && <MembersTab data={data} reload={reload} />}
      {tab === 'signups' && <SignupsTab data={data} reload={reload} />}
      {tab === 'investments' && <InvestmentsTab data={data} reload={reload} />}
      {tab === 'ledger' && <LedgerTab data={data} reload={reload} />}
      {tab === 'projects' && <ProjectsTab data={data} reload={reload} />}
      {tab === 'documents' && <DocumentsTab data={data} reload={reload} />}
      {tab === 'announcements' && <AnnouncementsTab data={data} reload={reload} />}
      {tab === 'opinions' && <OpinionsTab data={data} reload={reload} />}
      {tab === 'reports' && <ReportsTab data={data} />}
      {tab === 'audit' && <AuditTab data={data} />}
      {tab === 'settings' && <SettingsTab data={data} reload={reload} />}
    </div>
  )
}

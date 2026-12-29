'use client'

import { AssociationOverview } from '@/components/association-overview'
import { RequireAuth } from '@/components/require-auth'
import { useAuth } from '@/components/auth-provider'
import { AuthWait } from '@/components/auth-wait'
import LoginPage from './login/page'

export default function HomePage() {
  const { ready, session, member } = useAuth()

  if (!ready) return <AuthWait label="প্রস্তুত হচ্ছে…" />

  if (session && member?.login_status === 'approved' && member.active) {
    return (
      <RequireAuth>
        <div className="page">
          <div>
            <h1 className="page-title">সমিতির তথ্য</h1>
            <p className="page-sub">প্রকল্প, ঘোষণা ও সমিতির সংক্ষিপ্ত চিত্র</p>
          </div>
          <AssociationOverview />
        </div>
      </RequireAuth>
    )
  }

  return <LoginPage />
}

'use client'

import { AssociationOverview } from '@/components/association-overview'
import { RequireAuth } from '@/components/require-auth'

export default function HomePage() {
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

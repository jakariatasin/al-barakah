'use client'

import { useEffect, useState } from 'react'
import { Badge, Card, Empty, Notice } from '@/components/ui'
import { BrandLoader } from '@/components/brand-loader'
import { RequireAuth } from '@/components/require-auth'
import { getMemberProjects } from '@/lib/member-content'
import { PROJECT_STATUS } from '@/lib/labels'
import { dateLabel, tk } from '@/lib/format'
import type { Project } from '@/lib/types'

export function ProjectsClient() {
  return (
    <RequireAuth>
      <ProjectsBody />
    </RequireAuth>
  )
}

function ProjectsBody() {
  const [projects, setProjects] = useState<Project[]>([])
  const [error, setError] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    void getMemberProjects().then((result) => {
      if (!alive) return
      setProjects(result.data)
      setError(Boolean(result.error))
      setReady(true)
    })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="page">
      <div>
        <h1 className="page-title">সমিতির প্রকল্প</h1>
        <p className="page-sub">চলমান, পরিকল্পিত ও সম্পন্ন উদ্যোগের হালনাগাদ তালিকা</p>
      </div>

      {!ready ? (
        <BrandLoader size="md" label="প্রকল্প আনা হচ্ছে…" />
      ) : error ? (
        <Notice tone="warn" title="প্রকল্প আনা যায়নি">একটু পরে আবার চেষ্টা করুন।</Notice>
      ) : projects.length === 0 ? (
        <Empty>এখনো কোনো প্রকল্প প্রকাশ করা হয়নি।</Empty>
      ) : (
        <div className="grid-2">
          {projects.map((p) => {
            const status = PROJECT_STATUS[p.status]
            return (
              <Card key={p.id}>
                <div className="row" style={{ alignItems: 'flex-start', marginBottom: 8 }}>
                  <h2 className="card-title">{p.title}</h2>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </div>
                {p.summary && <p className="muted small" style={{ lineHeight: 1.7 }}>{p.summary}</p>}
                {p.description && (
                  <p className="small" style={{ marginTop: 10, lineHeight: 1.8, whiteSpace: 'pre-line' }}>
                    {p.description}
                  </p>
                )}
                <div className="project-meta">
                  {p.budget ? <span>বাজেট <b>{tk(p.budget)}</b></span> : null}
                  {p.start_on ? <span>শুরু <b>{dateLabel(p.start_on)}</b></span> : null}
                  {p.end_on ? <span>সমাপ্তি <b>{dateLabel(p.end_on)}</b></span> : null}
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

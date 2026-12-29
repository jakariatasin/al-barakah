import type { Metadata } from 'next'
import { Badge, Card, Empty, Notice } from '@/components/ui'
import { getDocuments } from '@/lib/content'
import { timestampDateLabel } from '@/lib/format'
import { safeHttpUrl } from '@/lib/urls'
import { FileText } from 'lucide-react'
import { Icon } from '@/components/icon'

export const revalidate = 60

export const metadata: Metadata = { title: 'নথিপত্র' }

export default async function DocumentsPage() {
  const documents = await getDocuments()

  const groups = new Map<string, typeof documents.data>()
  for (const doc of documents.data) {
    const key = doc.category?.trim() || 'সাধারণ'
    const list = groups.get(key) ?? []
    list.push(doc)
    groups.set(key, list)
  }

  return (
    <div className="page page-narrow">
      <div>
        <h1 className="page-title">নথিপত্র</h1>
        <p className="page-sub">গঠনতন্ত্র, নীতিমালা, সভার কার্যবিবরণী ও প্রতিবেদন</p>
      </div>

      {documents.error ? (
        <Notice tone="warn" title="নথি আনা যায়নি">একটু পরে আবার চেষ্টা করুন।</Notice>
      ) : documents.data.length === 0 ? (
        <Empty>এখনো কোনো নথি প্রকাশ করা হয়নি।</Empty>
      ) : (
        Array.from(groups.entries()).map(([category, docs]) => (
          <Card key={category} title={category} subtitle={`${docs.length}টি নথি`}>
            {docs.map((doc) => (
              <div className="doc-item" key={doc.id}>
                <div>
                  <div className="doc-title">
                    <Icon icon={FileText} size={18} />
                    {doc.title}
                  </div>
                  {doc.note && <p className="doc-note">{doc.note}</p>}
                  <p className="doc-note">প্রকাশ: {timestampDateLabel(doc.created_at)}</p>
                </div>
                {safeHttpUrl(doc.url) ? (
                  <a href={safeHttpUrl(doc.url) ?? '#'} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                    দেখুন
                  </a>
                ) : (
                  <span className="small muted">লিংক দেখানো যায়নি</span>
                )}
              </div>
            ))}
          </Card>
        ))
      )}

      <Card className="card-soft">
        <h2 className="card-title">নথি যুক্ত করার অনুরোধ</h2>
        <p className="muted small" style={{ marginTop: 6, lineHeight: 1.7 }}>
          কোনো নথি খুঁজে না পেলে অথবা নতুন নথি প্রকাশের প্রয়োজন হলে যোগাযোগ পাতার মাধ্যমে
          অ্যাডমিনের কাছে অনুরোধ পাঠান।
        </p>
        <div className="actions" style={{ marginTop: 14 }}>
          <a href="/contact" className="btn btn-outline btn-sm">যোগাযোগ করুন</a>
          <Badge tone="blue">PDF / ড্রাইভ লিংক</Badge>
        </div>
      </Card>
    </div>
  )
}

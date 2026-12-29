'use client'

import { useMemo } from 'react'
import { Badge, Card, Empty, Notice, Stat, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { summaryOf, totalDue } from '@/lib/admin-data'
import { downloadCsv } from '@/lib/csv'
import { bn, monthLabel, num, tk, todayISO } from '@/lib/format'

export function ReportsTab({ data }: { data: AdminData }) {
  const rows = useMemo(() => {
    return data.members.map((member) => {
      const dues = summaryOf(data, member.id)
      return { member, dues }
    })
  }, [data])

  const monthly = data.monthly.map((row) => ({
    key: row.month.slice(0, 7),
    total: row.total,
    count: row.member_count,
  }))

  const totals = {
    due: totalDue(data),
    paid: rows.reduce((s, r) => s + (r.dues?.paid_count ?? 0), 0),
    total: data.overview.savings,
  }

  const collectionTotal = monthly.reduce((s, m) => s + m.total, 0)

  function exportDues() {
    downloadCsv(`বারাকাহ-বকেয়া-${todayISO()}.csv`, [
      ['সদস্য নং', 'নাম', 'মোবাইল', 'মাসিক হার', 'পরিশোধিত মাস', 'বকেয়া মাস', 'বকেয়া টাকা', 'মোট জমা', 'বার্ষিক এককালীন'],
      ...rows.map(({ member, dues }) => [
        member.member_no,
        member.name,
        member.phone ?? '',
        member.rate,
        dues?.paid_count ?? 0,
        dues?.unpaid_count ?? 0,
        dues?.due ?? 0,
        dues?.savings ?? 0,
        dues?.annual_paid ? 'পরিশোধিত' : (dues?.annual_amount ?? 0),
      ]),
    ])
  }

  function exportMonthly() {
    downloadCsv(`বারাকাহ-আদায়-${todayISO()}.csv`, [
      ['মাস', 'আদায়কৃত টাকা', 'সদস্য সংখ্যা'],
      ...monthly.map((m) => [monthLabel(`${m.key}-01`), m.total, m.count]),
    ])
  }

  return (
    <div className="stack">
      <div className="grid-4">
        <Stat label="মোট সঞ্চয়" value={tk(totals.total)} hint="সক্রিয় জমা" tone="green" />
        <Stat label="মোট বকেয়া" value={tk(totals.due)} hint="সব সদস্য, সম্পূর্ণ হিসাব" tone="red" />
        <Stat label="১২ মাসে আদায়" value={tk(collectionTotal)} hint="জমার তারিখ অনুযায়ী" tone="blue" />
        <Stat label="শেষ ১২ মাসের গড়" value={tk(collectionTotal / 12)} tone="navy" />
      </div>

      <Card
        title="মাসভিত্তিক আদায়"
        subtitle="জমার তারিখ অনুযায়ী সর্বশেষ ১২ মাস"
        action={<button type="button" className="btn btn-outline btn-sm" onClick={exportMonthly}>CSV ডাউনলোড</button>}
      >
        <Table head={['মাস', 'আদায়কৃত টাকা', 'কতজন সদস্য']} minWidth={480}>
          {monthly.map((m) => (
            <tr key={m.key}>
              <td>{monthLabel(`${m.key}-01`)}</td>
              <td className="num">{tk(m.total)}</td>
              <td className="num">{num(m.count)} জন</td>
            </tr>
          ))}
        </Table>
        <p className="table-note">
          শুধু সক্রিয় (বাতিল নয় এমন) জমা গণনা করা হয়েছে। বার্ষিক এককালীনও অন্তর্ভুক্ত।
        </p>
      </Card>

      <Card
        title="সদস্য অনুযায়ী অবস্থা"
        subtitle="কার কত টাকা জমা, কত বাকি"
        action={<button type="button" className="btn btn-outline btn-sm" onClick={exportDues}>CSV ডাউনলোড</button>}
      >
        {rows.length === 0 ? (
          <Empty>কোনো সদস্য নেই।</Empty>
        ) : (
          <Table head={['নং', 'সদস্য', 'হার', 'পরিশোধিত', 'বকেয়া', 'বকেয়া টাকা', 'মোট জমা', 'বার্ষিক']} minWidth={860}>
            {rows.map(({ member, dues }) => (
              <tr key={member.id} className={member.active ? undefined : 'is-muted'}>
                <td className="num">{bn(member.member_no)}</td>
                <td>{member.name}</td>
                <td className="num">{tk(member.rate)}</td>
                <td className="num">{num(dues?.paid_count ?? 0)} মাস</td>
                <td className="num">{num(dues?.unpaid_count ?? 0)} মাস</td>
                <td className="num" style={{ color: dues?.due ? 'var(--red)' : undefined }}>{tk(dues?.due ?? 0)}</td>
                <td className="num">{tk(dues?.savings ?? 0)}</td>
                <td>
                  {dues?.annual_paid
                    ? <Badge tone="green">পরিশোধিত</Badge>
                    : <Badge tone="amber">বাকি {tk(dues?.annual_amount ?? 0)}</Badge>}
                </td>
              </tr>
            ))}
          </Table>
        )}
        <p className="table-note">
          বকেয়া হিসাব: সদস্যের বকেয়া-শুরুর মাস থেকে চলতি মাস পর্যন্ত যেসব মাসের জমা নেই × মাসিক হার। পুরোনো সদস্যদের ডিফল্ট শুরু ২০২৬ জানুয়ারি।
        </p>
      </Card>

      <Notice tone="info" title="হিসাবের ভিত্তি">
        পুরোনো সদস্যদের মাসিক জমা ২০২৬ জানুয়ারি থেকে গণনা করা হয়। নতুন সদস্যের শুরুর মাস সদস্য
        রেকর্ডে আলাদা করে রাখা যায়। প্রতি মাসের ১৫ তারিখ পার হলে সেই মাসের জমা বকেয়া হিসেবে ধরা হয়।
        বাতিল করা জমা কোনো হিসাবে যোগ হয় না, তবে অডিট লগে থাকে।
      </Notice>
    </div>
  )
}

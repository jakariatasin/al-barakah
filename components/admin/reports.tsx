'use client'

import { useMemo } from 'react'
import { Badge, Card, Empty, Notice, Stat, Table } from '@/components/ui'
import type { AdminData } from '@/lib/admin-data'
import { summarize } from '@/lib/finance'
import { downloadCsv } from '@/lib/csv'
import { bn, monthLabel, num, tk, todayISO } from '@/lib/format'

function lastMonths(count: number): string[] {
  const { y, m } = (() => {
    const s = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date())
    const [yy, mm] = s.split('-').map(Number)
    return { y: yy, m: mm }
  })()
  const out: string[] = []
  let index = y * 12 + (m - 1)
  for (let i = 0; i < count; i++) {
    out.unshift(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`)
    index -= 1
  }
  return out
}

export function ReportsTab({ data }: { data: AdminData }) {
  const months = useMemo(() => lastMonths(12), [])

  const rows = useMemo(() => {
    return data.members.map((member) => {
      const dues = summarize(member, data.deposits.filter((d) => d.member_id === member.id))
      return { member, dues }
    })
  }, [data.members, data.deposits])

  const monthly = useMemo(
    () =>
      months.map((key) => {
        const list = data.deposits.filter(
          (d) => !d.reversed_at && (d.received_on ?? '').slice(0, 7) === key,
        )
        const total = list.reduce((s, d) => s + Number(d.amount), 0)
        const count = new Set(list.map((d) => d.member_id)).size
        return { key, total, count }
      }),
    [months, data.deposits],
  )

  const totals = rows.reduce(
    (acc, r) => {
      acc.due += r.dues.due
      acc.paid += r.dues.paidCount
      acc.total += r.dues.total
      return acc
    },
    { due: 0, paid: 0, total: 0 },
  )

  const collectionTotal = monthly.reduce((s, m) => s + m.total, 0)

  function exportDues() {
    downloadCsv(`বারাকাহ-বকেয়া-${todayISO()}.csv`, [
      ['সদস্য নং', 'নাম', 'মোবাইল', 'মাসিক হার', 'পরিশোধিত মাস', 'বকেয়া মাস', 'বকেয়া টাকা', 'মোট জমা', 'বার্ষিক এককালীন'],
      ...rows.map(({ member, dues }) => [
        member.member_no,
        member.name,
        member.phone ?? '',
        member.rate,
        dues.paidCount,
        dues.unpaidKeys.length,
        dues.due,
        dues.total,
        dues.annualPaid ? 'পরিশোধিত' : dues.annualAmount,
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
        <Stat label="মোট বকেয়া" value={tk(totals.due)} hint="সব সদস্য" tone="red" />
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
                <td className="num">{num(dues.paidCount)} মাস</td>
                <td className="num">{num(dues.unpaidKeys.length)} মাস</td>
                <td className="num" style={{ color: dues.due ? 'var(--red)' : undefined }}>{tk(dues.due)}</td>
                <td className="num">{tk(dues.total)}</td>
                <td>
                  {dues.annualPaid
                    ? <Badge tone="green">পরিশোধিত</Badge>
                    : <Badge tone="amber">বাকি {tk(dues.annualAmount)}</Badge>}
                </td>
              </tr>
            ))}
          </Table>
        )}
        <p className="table-note">
          বকেয়া হিসাব: ২০২৬ জানুয়ারি থেকে চলতি মাস পর্যন্ত যেসব মাসের জমা নেই × মাসিক হার।
        </p>
      </Card>

      <Notice tone="info" title="হিসাবের ভিত্তি">
        মাসিক জমা ২০২৬ জানুয়ারি থেকে গণনা করা হয়। প্রতি মাসের ১৫ তারিখ পার হলে সেই মাসের জমা
        বকেয়া হিসেবে ধরা হয়। বাতিল করা জমা কোনো হিসাবে যোগ হয় না, তবে অডিট লগে থাকে।
      </Notice>
    </div>
  )
}

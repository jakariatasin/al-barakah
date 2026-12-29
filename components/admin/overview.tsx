'use client'

import { useMemo } from 'react'
import { Badge, Card, Empty, Stat, Table } from '@/components/ui'
import { memberName, summaryOf, totalDue, type AdminData } from '@/lib/admin-data'
import { ACTION_LABELS, ENTITY_LABELS } from '@/lib/labels'
import { bn, dateLabel, monthLabel, num, timeLabel, tk, todayISO } from '@/lib/format'
import type { Member } from '@/lib/types'

export function OverviewTab({ data, onTab }: { data: AdminData; onTab: (id: string) => void }) {
  const stats = useMemo(() => {
    const activeMembers = data.members.filter((m) => m.active)
    const dueRows: { member: Member; due: number; unpaid: number }[] = []
    for (const m of data.members) {
      const dues = summaryOf(data, m.id)
      if ((dues?.due ?? 0) > 0) dueRows.push({ member: m, due: dues?.due ?? 0, unpaid: dues?.unpaid_count ?? 0 })
    }
    dueRows.sort((a, b) => b.due - a.due)
    return {
      activeCount: activeMembers.length,
      collectedThisMonth: data.overview.collected_this_month,
      totalDue: totalDue(data),
      dueRows,
      pendingInvestments: data.investmentTotals.pending_count,
      newOpinions: data.opinions.filter((o) => o.status === 'new').length,
      income: data.ledgerTotals.income,
      expense: data.ledgerTotals.expense,
    }
  }, [data])

  const recentDeposits = [...data.deposits]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 10)

  return (
    <div className="stack">
      <div className="grid-4">
        <Stat label="সক্রিয় সদস্য" value={`${num(stats.activeCount)} জন`} hint={`মোট ${num(data.members.length)} জনের মধ্যে`} tone="navy" />
        <Stat label="মোট সঞ্চয়" value={tk(data.total)} hint="সক্রিয় সব জমা" tone="green" />
        <Stat label="এই মাসে সংগ্রহ" value={tk(stats.collectedThisMonth)} hint={monthLabel(todayISO())} tone="blue" />
        <Stat label="মোট বকেয়া" value={tk(stats.totalDue)} hint={`${num(stats.dueRows.length)} জনের বকেয়া · সব সদস্য`} tone={stats.totalDue ? 'red' : 'green'} />
      </div>

      <div className="grid-4">
        <Stat label="পর্যালোচনাধীন বিনিয়োগ" value={`${num(stats.pendingInvestments)}টি`} tone="amber" />
        <Stat label="নতুন মতামত" value={`${num(stats.newOpinions)}টি`} tone="amber" />
        <Stat label="আয়" value={tk(stats.income)} hint="আয়-ব্যয় খাতা" tone="green" />
        <Stat label="ব্যয়" value={tk(stats.expense)} hint="আয়-ব্যয় খাতা" tone="red" />
      </div>

      <div className="panel-grid">
        <Card
          title="সাম্প্রতিক জমা"
          subtitle="সর্বশেষ এন্ট্রি"
          action={<button type="button" className="btn btn-outline btn-sm" onClick={() => onTab('deposits')}>সব জমা</button>}
        >
          {recentDeposits.length === 0 ? (
            <Empty>এখনো কোনো জমা নেই।</Empty>
          ) : (
            <Table head={['সদস্য', 'সময়কাল', 'টাকা', 'অবস্থা']} minWidth={520}>
              {recentDeposits.map((d) => (
                <tr key={d.id} className={d.reversed_at ? 'is-muted' : undefined}>
                  <td>{memberName(data, d.member_id)}</td>
                  <td>{d.kind === 'annual' ? `বার্ষিক ${bn(d.period.slice(0, 4))}` : monthLabel(d.period)}</td>
                  <td className="num">{tk(d.amount)}</td>
                  <td>{d.reversed_at ? <Badge tone="red">বাতিল</Badge> : <Badge tone="green">সক্রিয়</Badge>}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <div className="stack">
          <Card
            title="সর্বোচ্চ বকেয়া"
            action={<button type="button" className="btn btn-outline btn-sm" onClick={() => onTab('reports')}>রিপোর্ট</button>}
          >
            {stats.dueRows.length === 0 ? (
              <Empty>সবার জমা হালনাগাদ।</Empty>
            ) : (
              <div className="list">
                {stats.dueRows.slice(0, 6).map(({ member, due, unpaid }) => (
                  <div className="list-item" key={member.id}>
                    <div>
                      <div className="list-title">{member.name}</div>
                      <p className="list-text">{num(unpaid)} মাস বাকি · সদস্য নং {bn(member.member_no)}</p>
                    </div>
                    <strong style={{ color: 'var(--red)' }}>{tk(due)}</strong>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="সাম্প্রতিক কার্যক্রম" subtitle="অডিট লগ">
            {data.audit.length === 0 ? (
              <Empty>কোনো লগ নেই।</Empty>
            ) : (
              <div className="list">
                {data.audit.slice(0, 6).map((a) => (
                  <div className="list-item" key={a.id}>
                    <div>
                      <div className="list-title" style={{ fontWeight: 500, fontSize: 14.5 }}>
                        {ENTITY_LABELS[a.entity] || a.entity} — {ACTION_LABELS[a.action] || a.action}
                      </div>
                      <p className="list-text">{a.actor_name || 'সিস্টেম'}</p>
                    </div>
                    <span className="small muted" style={{ whiteSpace: 'nowrap' }}>{timeLabel(a.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Card title="দ্রুত কাজ">
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => onTab('deposits')}>জমা তুলুন</button>
          <button type="button" className="btn btn-outline" onClick={() => onTab('members')}>সদস্য যোগ করুন</button>
          <button type="button" className="btn btn-outline" onClick={() => onTab('announcements')}>ঘোষণা দিন</button>
          <button type="button" className="btn btn-outline" onClick={() => onTab('opinions')}>মতামত দেখুন</button>
          <button type="button" className="btn btn-ghost" onClick={() => onTab('settings')}>সেটিংস</button>
        </div>
        <p className="table-note">
          সর্বশেষ জমা: {recentDeposits[0] ? `${memberName(data, recentDeposits[0].member_id)} — ${tk(recentDeposits[0].amount)} (${dateLabel(recentDeposits[0].received_on)})` : 'কোনো জমা নেই'}
        </p>
      </Card>
    </div>
  )
}

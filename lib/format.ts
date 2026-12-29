// বাংলা সংখ্যা, টাকা, তারিখ ও সময় — ICU-র উপর নির্ভর না করে নিজে হিসাব করা হয়
const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']

export const BN_MONTHS = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
]

export const BN_MONTHS_SHORT = [
  'জানু', 'ফেব', 'মার্চ', 'এপ্রি', 'মে', 'জুন',
  'জুলা', 'আগ', 'সেপ্ট', 'অক্টো', 'নভে', 'ডিসে',
]

/** যেকোনো ইংরেজি অঙ্ককে বাংলা অঙ্কে বদলায় */
export function bn(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)])
}

/** শূন্য দিয়ে ঘর ভরে বাংলা অঙ্কে লেখে */
export function bnPad(value: number | string, width: number): string {
  return bn(String(value).padStart(width, '0'))
}

/** দক্ষিণ এশীয় ঘর ভাগ (১২,৩৪,৫৬৭) */
function group(value: number): string {
  const s = String(Math.abs(Math.trunc(value)))
  if (s.length <= 3) return s
  const head = s.slice(0, -3)
  const tail = s.slice(-3)
  return head.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + tail
}

/** টাকার অঙ্ক: ৳ ২,৪০,০০০ */
export function tk(value: number | string | null | undefined): string {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '৳ ০'
  const fixed = Math.abs(n).toFixed(2)
  const trimmed = fixed.endsWith('.00') ? fixed.slice(0, -3) : fixed
  const [int, dec] = trimmed.split('.')
  return `${n < 0 ? '-' : ''}৳ ${bn(group(Number(int)))}${dec ? '.' + bn(dec) : ''}`
}

/** সাধারণ সংখ্যা: ৩২, ১২,৫০০ */
export function num(value: number | string | null | undefined): string {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '০'
  return bn(group(n))
}

export function pct(part: number, whole: number): string {
  if (!whole) return '০%'
  return `${bn(Math.round((part / whole) * 100))}%`
}

type DateParts = { y: number; m: number; d: number }

function parts(iso: string | null | undefined): DateParts | null {
  if (!iso) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return null
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
}

function looksLikeTimestamp(iso: string): boolean {
  return iso.includes('T') || iso.includes(' ')
}

/** timestamptz → ঢাকার ক্যালেন্ডার তারিখ */
export function dhakaDateParts(iso: string | null | undefined): DateParts | null {
  if (!iso) return null
  if (!looksLikeTimestamp(iso)) return parts(iso)
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return parts(iso)
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  })
  const [y, m, day] = fmt.format(d).split('-').map(Number)
  return { y, m, d: day }
}

/** তারিখ-মাত্র মান (YYYY-MM-DD): ১৬ ডিসেম্বর ২০২৬ */
export function dateLabel(iso: string | null | undefined): string {
  const p = parts(iso)
  if (!p) return '—'
  return `${bn(p.d)} ${BN_MONTHS[p.m - 1]} ${bn(p.y)}`
}

/** তারিখ-মাত্র মান: ১৬/১২/২০২৬ */
export function dateShort(iso: string | null | undefined): string {
  const p = parts(iso)
  if (!p) return '—'
  return `${bnPad(p.d, 2)}/${bnPad(p.m, 2)}/${bn(p.y)}`
}

/** timestamptz → ঢাকার তারিখ: ১৬ ডিসেম্বর ২০২৬ */
export function timestampDateLabel(iso: string | null | undefined): string {
  const p = dhakaDateParts(iso)
  if (!p) return '—'
  return `${bn(p.d)} ${BN_MONTHS[p.m - 1]} ${bn(p.y)}`
}

/** timestamptz → ঢাকার তারিখ: ১৬/১২/২০২৬ */
export function timestampDateShort(iso: string | null | undefined): string {
  const p = dhakaDateParts(iso)
  if (!p) return '—'
  return `${bnPad(p.d, 2)}/${bnPad(p.m, 2)}/${bn(p.y)}`
}

/** ডিসেম্বর ২০২৬ (মাসিক জমার সময়কাল) */
export function monthLabel(iso: string | null | undefined): string {
  const p = parts(iso)
  if (!p) return '—'
  return `${BN_MONTHS[p.m - 1]} ${bn(p.y)}`
}

/** ২০২৬ */
export function yearLabel(iso: string | null | undefined): string {
  const p = parts(iso)
  return p ? bn(p.y) : '—'
}

/** ১৬/১২/২০২৬, ১০:৩০ (ঢাকার সময়) */
export function timeLabel(ts: string | null | undefined): string {
  if (!ts) return '—'
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return '—'
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  })
  const p: Record<string, string> = {}
  for (const x of fmt.formatToParts(d)) p[x.type] = x.value
  return `${bn(p.day)}/${bn(p.month)}/${bn(p.year)}, ${bn(p.hour)}:${bn(p.minute)}`
}

/** ঢাকার আজকের তারিখ YYYY-MM-DD */
export function todayISO(): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  })
  return fmt.format(new Date())
}

/** ২০২৬-১২-১৬ → ২০২৬ */
export function isoYear(iso: string): string {
  return iso.slice(0, 4)
}

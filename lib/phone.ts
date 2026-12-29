/** বাংলাদেশি মোবাইল নম্বর ০১XXXXXXXXX আকারে আনে। */
export function normalizeBdPhone(input: string | null | undefined): string | null {
  const digits = String(input ?? '').replace(/[^0-9]/g, '')
  if (!digits) return null

  let local = digits
  if (local.startsWith('880') && local.length === 13) local = `0${local.slice(3)}`
  if (local.length === 10 && local.startsWith('1')) local = `0${local}`

  if (!/^01[3-9][0-9]{8}$/.test(local)) return null
  return local
}

export function authEmailForPhone(phone: string, domain: string): string {
  return `${phone}@${domain}`
}

/** Equal installment amounts; the last one takes any leftover paisa. */
export function splitInstallments(amount: number, count: number): number[] {
  if (!Number.isFinite(amount) || amount <= 0) return []
  if (!Number.isInteger(count) || count < 1) return []
  const totalPaisa = Math.round(amount * 100)
  const base = Math.floor(totalPaisa / count)
  if (base < 1) return []
  const parts = Array.from({ length: count }, () => base)
  parts[count - 1] = totalPaisa - base * (count - 1)
  return parts.map((paisa) => paisa / 100)
}

/** Add calendar months, keeping the day when the target month is long enough. */
export function addMonthsISO(iso: string, months: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate()
  const safeDay = Math.min(day, lastDay)
  const y = cursor.getUTCFullYear()
  const m = String(cursor.getUTCMonth() + 1).padStart(2, '0')
  const d = String(safeDay).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function installmentPlan(amount: number, count: number, firstDueOn: string) {
  return splitInstallments(amount, count).map((part, index) => ({
    amount: part,
    due_on: addMonthsISO(firstDueOn, index),
  }))
}

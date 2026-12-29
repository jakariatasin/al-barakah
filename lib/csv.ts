export type CsvValue = string | number | null | undefined

function neutralize(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) return `'${value}`
  return value
}

function cell(value: CsvValue): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `"${String(value)}"`
  }
  const text = neutralize(String(value ?? ''))
  return `"${text.replace(/"/g, '""')}"`
}

/** স্প্রেডশিটে খোলার উপযোগী CSV ডাউনলোড (UTF-8 BOM সহ) */
export function downloadCsv(filename: string, rows: CsvValue[][]) {
  const csv = rows.map((row) => row.map(cell).join(',')).join('\r\n')
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function csvCell(value: CsvValue): string {
  return cell(value)
}

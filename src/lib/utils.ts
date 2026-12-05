/** Small, dependency-free helpers shared by the editor and the ATS engine. */

export const uid = (prefix = 'id'): string =>
  `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`

export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n))

export const cx = (...parts: (string | false | null | undefined)[]): string =>
  parts.filter(Boolean).join(' ')

export const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/**
 * Formats a stored date. Accepts "2021-03", "2021-03-15", "Mar 2021",
 * "2021" or free text — anything unparseable is passed through untouched so
 * the user is never fighting the form.
 */
export function formatDate(
  raw: string,
  format: 'MMM YYYY' | 'MMMM YYYY' | 'MM/YYYY' | 'YYYY.MM' | 'YYYY',
): string {
  const value = raw.trim()
  if (!value) return ''
  const iso = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value)
  if (!iso) return value
  const year = iso[1]
  const month = Number(iso[2])
  if (month < 1 || month > 12) return value
  switch (format) {
    case 'MMM YYYY':
      return `${MONTHS[month - 1]} ${year}`
    case 'MMMM YYYY':
      return `${MONTHS_LONG[month - 1]} ${year}`
    case 'MM/YYYY':
      return `${String(month).padStart(2, '0')}/${year}`
    case 'YYYY.MM':
      return `${year}.${String(month).padStart(2, '0')}`
    case 'YYYY':
      return year
    default:
      return `${MONTHS[month - 1]} ${year}`
  }
}

export function dateRange(
  start: string,
  end: string,
  current: boolean,
  format: 'MMM YYYY' | 'MMMM YYYY' | 'MM/YYYY' | 'YYYY.MM' | 'YYYY',
): string {
  const s = formatDate(start, format)
  const e = current ? 'Present' : formatDate(end, format)
  if (!s && !e) return ''
  if (!e) return s
  if (!s) return e
  return `${s} — ${e}`
}

/** Rough but stable text metrics — used for page estimation only. */
export function wordCount(text: string): number {
  const m = text.trim().match(/[A-Za-z0-9][A-Za-z0-9'’./+#-]*/g)
  return m ? m.length : 0
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'resume'
  )
}

export function formatRelative(ts: number): string {
  const diff = Math.max(0, Date.now() - ts)
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins === 1) return '1 min ago'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return new Date(ts).toLocaleDateString()
}

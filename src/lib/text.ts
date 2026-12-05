import type { Entry, Resume, Section } from '../types'
import { dateRange, formatDate } from './utils'

const BULLET = '- '

export function entryDates(entry: Entry, resume: Resume): string {
  return dateRange(entry.startDate, entry.endDate, entry.current, resume.theme.dateFormat)
}

export function entryHeading(entry: Entry): string {
  return entry.title.trim()
}

/** "Grab — Kuala Lumpur, MY" without empty leftovers. */
export function entryOrgLine(entry: Entry): string {
  const parts = [entry.organization.trim(), entry.location.trim()].filter(Boolean)
  return parts.join(' — ')
}

export function sectionBody(section: Section, resume: Resume): string[] {
  const out: string[] = []
  if (section.kind === 'summary') {
    const text = section.entries[0]?.bullets.join(' ')?.trim()
    if (text) out.push(text)
    return out
  }
  if (section.kind === 'skills' || section.kind === 'languages') {
    for (const entry of section.entries) {
      const tags = entry.tags.map((t) => t.trim()).filter(Boolean)
      if (!tags.length) continue
      out.push(entry.title.trim() ? `${entry.title.trim()}: ${tags.join(', ')}` : tags.join(', '))
    }
    return out
  }
  for (const entry of section.entries) {
    const title = entry.title.trim()
    const org = entryOrgLine(entry)
    const dates = entryDates(entry, resume)
    const meta = entry.meta.trim()
    if (title) out.push(title)
    const sub = [org, dates].filter(Boolean).join('  |  ')
    if (sub) out.push(sub)
    if (meta) out.push(meta)
    if (entry.link.trim()) out.push(entry.link.trim())
    for (const b of entry.bullets) {
      const text = b.trim()
      if (text) out.push(BULLET + text)
    }
  }
  return out
}

/** A section counts as visible only if it is enabled *and* has something in it. */
export function hasContent(section: Section): boolean {
  if (!section.entries.length) return false
  // A skill group with a label but no skills is still empty — it would print
  // as "Languages:" followed by nothing.
  if (section.kind === 'skills' || section.kind === 'languages') {
    return section.entries.some((e) => e.tags.some((tg) => tg.trim()))
  }
  if (section.kind === 'summary') {
    return section.entries.some((e) => e.bullets.some((b) => b.trim()))
  }
  return section.entries.some((e) =>
    Boolean(
      e.title.trim() ||
      e.organization.trim() ||
      e.location.trim() ||
      e.meta.trim() ||
      e.link.trim() ||
      e.bullets.some((b) => b.trim()) ||
      e.tags.some((tg) => tg.trim()),
    ),
  )
}

export function visibleSections(resume: Resume): Section[] {
  return resume.sections.filter((s) => s.visible && hasContent(s))
}

/** The exact text an ATS extracts from the exported document. */
export function resumePlainText(resume: Resume): string {
  const p = resume.profile
  const lines: string[] = []
  if (p.fullName.trim()) lines.push(p.fullName.trim())
  if (p.headline.trim()) lines.push(p.headline.trim())
  const contact = [p.email, p.phone, p.location, p.website, p.linkedin, p.github]
    .map((v) => v.trim())
    .filter(Boolean)
  if (contact.length) lines.push(contact.join(' | '))
  for (const extra of p.extras) {
    if (extra.value.trim()) lines.push(`${extra.label.trim()}: ${extra.value.trim()}`)
  }
  for (const section of visibleSections(resume)) {
    lines.push('')
    lines.push(section.title.toUpperCase())
    lines.push(...sectionBody(section, resume))
  }
  return lines.join('\n')
}

/** Everything searchable — used by keyword matching. */
export function resumeSearchText(resume: Resume): string {
  return resumePlainText(resume)
}

export const STANDARD_HEADINGS: Record<string, string[]> = {
  summary: ['summary', 'profile', 'professional summary', 'about', 'objective', 'career summary', 'executive summary'],
  experience: ['experience', 'work experience', 'professional experience', 'employment', 'employment history', 'work history', 'career history', 'relevant experience'],
  education: ['education', 'academic background', 'academic qualifications', 'qualifications'],
  skills: ['skills', 'technical skills', 'core competencies', 'competencies', 'technologies', 'expertise', 'areas of expertise'],
  projects: ['projects', 'selected projects', 'personal projects', 'portfolio'],
  certifications: ['certifications', 'certificates', 'licenses', 'certifications & licenses', 'credentials'],
  awards: ['awards', 'honours', 'honors', 'awards & honours', 'awards and honours', 'awards honours', 'achievements'],
  publications: ['publications', 'papers', 'research', 'selected publications'],
  languages: ['languages', 'language skills'],
  custom: [],
}

export function isStandardHeading(kind: Section['kind'], title: string): boolean {
  const list = STANDARD_HEADINGS[kind] ?? []
  const norm = title.trim().toLowerCase().replace(/[^a-z& ]/g, '')
  return list.includes(norm)
}

export interface ParsedField {
  label: string
  value: string
  ok: boolean
}

export interface ParseSimulation {
  text: string
  fields: ParsedField[]
  headings: { title: string; recognized: boolean }[]
  roles: { title: string; company: string; dates: string }[]
  bulletCount: number
  charCount: number
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
const PHONE_RE = /(\+?\d[\d ()-]{7,}\d)/
const URL_RE = /((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\/[^\s|]*)?)/i
// Covers every date format the app can emit: "Mar 2021", "2021", "2021.03",
// "03/2021" and the "Present" sentinel.
const DATE_TOKEN =
  '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s*\\d{4}|\\d{4}[./-]\\d{1,2}|\\d{1,2}[/-]\\d{4}|\\d{4}'
const DATE_RANGE_RE = new RegExp(`(${DATE_TOKEN})\\s*[–—−-]\\s*(${DATE_TOKEN}|present|current)`, 'i')

/**
 * A deliberately literal parser: simulates how a cheap ATS reads the
 * exported plain text. It is not "correct", and that is the point — if this
 * parser gets confused, a real one probably will too.
 */
export function simulateParse(resume: Resume): ParseSimulation {
  const text = resumePlainText(resume)
  const lines = text.split('\n').map((l) => l.trim())
  const head = lines.slice(0, 6).join('\n')
  const email = EMAIL_RE.exec(head)?.[0] ?? EMAIL_RE.exec(text)?.[0] ?? ''
  const phoneRaw = PHONE_RE.exec(head.replace(EMAIL_RE, ''))?.[0] ?? ''
  const firstNonEmpty = lines.find(Boolean) ?? ''
  const looksLikeHeading =
    /^(professional summary|work experience|professional experience|education|skills|technical skills|summary|projects|selected projects|certifications|awards|languages)\b/i.test(firstNonEmpty)
  // Strip email addresses first, otherwise "gmail.com" is read as a link.
  const withoutEmails = text.replace(new RegExp(EMAIL_RE.source, 'gi'), ' ')
  const urls = Array.from(
    new Set(
      (withoutEmails.match(new RegExp(URL_RE.source, 'gi')) ?? [])
        .map((u) => u.trim())
        .filter((u) => !u.includes('@') && /\.[a-z]{2,}/i.test(u)),
    ),
  ).slice(0, 4)
  const headings = visibleSections(resume).map((s) => ({
    title: s.title,
    recognized: isStandardHeading(s.kind, s.title),
  }))
  const roles: { title: string; company: string; dates: string }[] = []
  const exp = resume.sections.find((s) => s.kind === 'experience' && s.visible)
  if (exp) {
    for (const entry of exp.entries) {
      const dates = entryDates(entry, resume)
      if (entry.title || entry.organization) {
        roles.push({ title: entry.title, company: entry.organization, dates })
      }
    }
  }
  const bulletCount = resume.sections.reduce(
    (n, s) => n + s.entries.reduce((m, e) => m + e.bullets.filter((b) => b.trim()).length, 0),
    0,
  )
  const fields: ParsedField[] = [
    { label: 'Name', value: firstNonEmpty, ok: firstNonEmpty.length > 2 && !looksLikeHeading },
    { label: 'Email', value: email, ok: Boolean(email) },
    {
      label: 'Phone',
      value: phoneRaw.trim(),
      ok: phoneRaw.replace(/\D/g, '').length >= 8,
    },
    { label: 'Links found', value: urls.join(', '), ok: urls.length > 0 },
    {
      label: 'Date ranges',
      value: String(DATE_RANGE_RE.test(text) ? (text.match(new RegExp(DATE_RANGE_RE.source, 'gi')) ?? []).length : 0),
      ok: DATE_RANGE_RE.test(text),
    },
  ]
  return {
    text,
    fields,
    headings,
    roles,
    bulletCount,
    charCount: text.length,
  }
}

export { formatDate }

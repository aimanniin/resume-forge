import type { Entry, Profile, Resume, Section, SectionKind } from '../types'
import { DEFAULT_THEME } from './defaults'
import { normaliseDateInput, splitBullets } from './coach'
import type { PdfLine, PdfTextResult } from './pdfText'
import { uid } from './utils'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface SectionReport {
  title: string
  kind: SectionKind
  entries: number
  bullets: number
  words: number
}

export interface ImportReport {
  pages: number
  chars: number
  sections: SectionReport[]
  contact: { name: boolean; email: boolean; phone: boolean; location: boolean; links: number }
  warnings: string[]
  /** 0–1, how much the parser trusts its own structure */
  confidence: number
}

export interface ParsedResume {
  resume: Resume
  report: ImportReport
}

/* ------------------------------------------------------------------ */
/*  Vocabulary                                                         */
/* ------------------------------------------------------------------ */

const HEADING_ALIASES: Record<string, SectionKind> = {}
const register = (kind: SectionKind, titles: string[]) => {
  for (const title of titles) HEADING_ALIASES[normaliseHeading(title)] = kind
}

register('summary', [
  'summary', 'professional summary', 'executive summary', 'career summary', 'profile',
  'professional profile', 'about me', 'about', 'objective', 'career objective',
  'summary of qualifications', 'personal statement', 'overview',
])
register('experience', [
  'experience', 'work experience', 'professional experience', 'employment',
  'employment history', 'work history', 'career history', 'relevant experience',
  'professional background', 'work background', 'experience history', 'positions held',
])
register('education', [
  'education', 'academic background', 'academic qualifications', 'education and training',
  'qualifications', 'academic history', 'educational background', 'education training',
])
register('skills', [
  'skills', 'technical skills', 'core skills', 'key skills', 'core competencies',
  'competencies', 'technologies', 'expertise', 'areas of expertise', 'technical expertise',
  'skills and abilities', 'skills expertise', 'technical proficiencies', 'tools',
  'skills and tools', 'technical stack', 'stack',
])
register('projects', [
  'projects', 'selected projects', 'personal projects', 'portfolio', 'side projects',
  'key projects', 'notable projects', 'project experience', 'open source',
])
register('certifications', [
  'certifications', 'certificates', 'licenses', 'licences', 'certifications and licenses',
  'certifications licenses', 'professional certifications', 'credentials', 'training',
])
register('awards', [
  'awards', 'honours', 'honors', 'awards and honours', 'awards honours', 'achievements',
  'key achievements', 'accomplishments', 'honours and awards', 'recognitions',
])
register('publications', [
  'publications', 'selected publications', 'papers', 'research', 'research publications',
  'presentations', 'talks', 'conference presentations', 'patents',
])
register('languages', ['languages', 'language skills', 'spoken languages'])
register('custom', [
  'volunteer', 'volunteering', 'volunteer experience', 'leadership', 'activities',
  'extracurricular activities', 'interests', 'hobbies', 'references', 'affiliations',
  'memberships', 'professional memberships', 'community involvement', 'additional information',
  'additional experience', 'other experience', 'military service', 'coursework',
])

function normaliseHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z& ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const BULLET_RE = /^[\s]*[•·▪▫◦‣∙▸▹►▶»■□*]\s*|^\s*[-–—]\s+/
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
const PHONE_RE = /(\+?\d[\d\s().-]{7,}\d)/
const URL_RE = /((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s|,)]*)?)/gi
const LINKEDIN_RE = /linkedin\.com\/[^\s|,)]+/i
const GITHUB_RE = /github\.com\/[^\s|,)]+/i

const MONTH_INDEX: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
}

const DATE_TOKEN =
  '(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?,?\\s*\\d{4}|\\d{4}[./-]\\d{1,2}|\\d{1,2}[/-]\\d{4}|\\d{4}'
const DATE_RANGE_RE = new RegExp(`(${DATE_TOKEN})\\s*(?:[–—−-]|to|until)\\s*(${DATE_TOKEN}|present|current|now|date)`, 'i')
const SINGLE_DATE_RE = new RegExp(`\\b(${DATE_TOKEN})\\b`, 'i')

/* ------------------------------------------------------------------ */
/*  Line normalisation                                                 */
/* ------------------------------------------------------------------ */

function isArtifact(text: string): boolean {
  const t = text.trim()
  if (!t) return true
  if (/^page\s+\d+(\s*(of|\/)\s*\d+)?$/i.test(t)) return true
  if (/^\d{1,3}$/.test(t)) return true // bare page number
  if (/^[-_=—\s]{4,}$/.test(t)) return true
  if (/^(curriculum vitae|resume|résumé)$/i.test(t)) return true
  return false
}

/** Re-joins words hyphenated across a line break. */
function mergeHyphenation(lines: PdfLine[]): PdfLine[] {
  const out: PdfLine[] = []
  for (const line of lines) {
    const prev = out[out.length - 1]
    if (prev && /[a-z]-$/.test(prev.text) && /^[a-z]/.test(line.text.trim())) {
      out[out.length - 1] = { ...prev, text: prev.text.slice(0, -1) + line.text.trim().replace(/^-\s*/, '') }
      continue
    }
    out.push(line)
  }
  return out
}

function stripBullet(text: string): string {
  return text.replace(BULLET_RE, '').trim()
}

const isBulletLine = (line: PdfLine): boolean => BULLET_RE.test(line.text)

/* ------------------------------------------------------------------ */
/*  Dates                                                              */
/* ------------------------------------------------------------------ */

interface DateInfo {
  start: string
  end: string
  current: boolean
  raw: string
  single: boolean
}

function toStoredDate(token: string): string {
  const t = token.trim().toLowerCase().replace(/,$/, '')
  const monthYear = /^([a-z]+)\.?\s*(\d{4})$/.exec(t)
  if (monthYear) {
    const month = MONTH_INDEX[monthYear[1]]
    if (month) return `${monthYear[2]}-${String(month).padStart(2, '0')}`
    return monthYear[2]
  }
  const dotted = /^(\d{4})[./-](\d{1,2})$/.exec(t)
  if (dotted) {
    const m = Number(dotted[2])
    return m >= 1 && m <= 12 ? `${dotted[1]}-${String(m).padStart(2, '0')}` : dotted[1]
  }
  const slashed = /^(\d{1,2})[/-](\d{4})$/.exec(t)
  if (slashed) {
    const m = Number(slashed[1])
    return m >= 1 && m <= 12 ? `${slashed[2]}-${String(m).padStart(2, '0')}` : slashed[2]
  }
  const year = /^(\d{4})$/.exec(t)
  if (year) return year[1]
  return ''
}

function extractDates(text: string): DateInfo | null {
  const range = DATE_RANGE_RE.exec(text)
  if (range) {
    const endToken = range[2].toLowerCase()
    const isCurrent = /present|current|now|date/.test(endToken)
    return {
      start: toStoredDate(range[1]),
      end: isCurrent ? '' : toStoredDate(range[2]),
      current: isCurrent,
      raw: range[0],
      single: false,
    }
  }
  const single = SINGLE_DATE_RE.exec(text)
  if (single) {
    return { start: toStoredDate(single[1]), end: '', current: false, raw: single[0], single: true }
  }
  return null
}

function stripDates(text: string): string {
  let out = text.replace(new RegExp(DATE_RANGE_RE.source, 'gi'), ' ')
  out = out.replace(new RegExp(`\\b(${DATE_TOKEN})\\b`, 'gi'), ' ')
  return out.replace(/[|·•–—,;:/]+\s*$/, '').replace(/^\s*[|·•–—,;:/]+/, '').replace(/\s{2,}/g, ' ').trim()
}

/* ------------------------------------------------------------------ */
/*  Header text helpers                                                */
/* ------------------------------------------------------------------ */

const SEPARATOR_RE = /\s+[—–|•·]\s+|\s+\|\s*|\s+at\s+(?=[A-Z])|\s{2,}/

function splitParts(text: string): string[] {
  return text
    .split(SEPARATOR_RE)
    .map((p) => p.replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '').trim())
    .filter(Boolean)
}

const looksLikePlace = (text: string): boolean =>
  /^[A-Z][A-Za-z .'-]{1,30}(?:,\s*[A-Za-z .'-]{2,30}){1,2}$/.test(text.trim()) && text.trim().length <= 48

const META_RE = /(gpa|cgpa|honours|honors|first class|distinction|credential|licen[cs]e id|id\s*[:#]|certified|score)/i

/* ------------------------------------------------------------------ */
/*  Entry parsing                                                      */
/* ------------------------------------------------------------------ */

interface HeaderInfo {
  title: string
  organization: string
  location: string
  meta: string
  dates: DateInfo | null
}

function buildHeader(headerLines: string[], kind: SectionKind): HeaderInfo {
  const dates: DateInfo | null = (() => {
    for (const line of headerLines) {
      const found = extractDates(line)
      if (found && !found.single) return found
    }
    for (const line of headerLines) {
      const found = extractDates(line)
      if (found) return found
    }
    return null
  })()

  const cleaned = headerLines
    .map((line) => stripDates(line))
    .filter((line) => line.length > 1)

  if (!cleaned.length) {
    return { title: '', organization: '', location: '', meta: '', dates }
  }

  // A single line often packs "Title — Company, City, Dates"
  const first = cleaned[0]
  const parts = splitParts(first)

  let title = parts[0] ?? ''
  let organization = parts[1] ?? ''
  let location = ''
  let meta = ''

  if (cleaned.length === 1) {
    if (parts.length >= 3) {
      location = parts[2]
    }
    if (parts.length >= 2 && looksLikePlace(parts[1]) && !organization) location = parts[1]
  } else {
    for (const line of cleaned.slice(1)) {
      const sub = splitParts(line)
      for (const part of sub) {
        if (META_RE.test(part) && !meta) meta = part
        else if (looksLikePlace(part) && !location) location = part
        else if (!organization) organization = part
        else if (!meta) meta = part
      }
    }
  }

  if (kind === 'education') {
    // Degrees are long; a trailing institution sometimes lands in `title`.
    if (!organization && /\b(university|college|institute|school|academy|polytechnic)\b/i.test(title)) {
      organization = title
      title = parts[1] ?? ''
    }
  }

  return { title: title.trim(), organization: organization.trim(), location: location.trim(), meta: meta.trim(), dates }
}

function makeEntry(header: HeaderInfo, bullets: string[]): Entry {
  return {
    id: uid('e'),
    title: header.title,
    organization: header.organization,
    location: header.location,
    startDate: header.dates?.start ?? '',
    endDate: header.dates?.end ?? '',
    current: header.dates?.current ?? false,
    meta: header.meta,
    link: '',
    bullets: bullets.filter((b) => b.trim()),
    tags: [],
  }
}

/**
 * Splits one section's lines into entries.
 *
 * The hard part is telling a wrapped bullet from a new job title. Signals used:
 * bullet glyphs, bold/larger type, an adjacent date line, and whether the text
 * reads like a sentence continuation (lowercase start, unfinished clause).
 */
function parseEntries(lines: PdfLine[], bodySize: number, kind: SectionKind): Entry[] {
  const entries: Entry[] = []
  let header: string[] = []
  let bullets: string[] = []

  const flush = () => {
    if (!header.length && !bullets.length) return
    const info = buildHeader(header, kind)
    if (!info.title && !info.organization && !bullets.length) {
      header = []
      return
    }
    entries.push(makeEntry(info, bullets))
    header = []
    bullets = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const text = line.text.trim()
    const next = lines[i + 1]
    const prevLine = lines[i - 1]

    if (isBulletLine(line)) {
      bullets.push(stripBullet(text))
      continue
    }

    const dateInfo = extractDates(text)
    const dateOnly = Boolean(dateInfo) && stripDates(text).length <= 2

    // Continuation of the previous bullet: lowercase start, or an unfinished
    // clause followed by more prose rather than a heading.
    if (bullets.length && !dateOnly) {
      const startsLower = /^[a-z]/.test(text)
      const prevBullet = bullets[bullets.length - 1] ?? ''
      const prevUnfinished = /[,;:–-]$/.test(prevBullet) || (prevBullet.length > 0 && !/[.!?]$/.test(prevBullet))
      const notTitleLike = !line.bold && line.size <= bodySize * 1.06
      const nextLine = lines[i + 1]
      const followedByDate = Boolean(nextLine && extractDates(nextLine.text))
      const shortTail = text.length <= 40 && notTitleLike && !followedByDate
      if (startsLower || (prevUnfinished && (text.length > 40 || shortTail))) {
        bullets[bullets.length - 1] = `${prevBullet} ${text}`.replace(/\s+/g, ' ').trim()
        continue
      }
    }

    const nextIsDate = Boolean(next && extractDates(next.text) && stripDates(next.text).length <= 2)
    const nextIsBullet = Boolean(next && isBulletLine(next))
    // "Senior Marketing Executive" followed by "Watsons · Kuala Lumpur · Mar 2016 – 2019"
    // starts a new entry even when the title itself carries no date or bold face.
    const nextHasDate = Boolean(next && extractDates(next.text))
    const titleLike = text.length <= 60 && !/[.;]$/.test(text)
    const startsNewEntry =
      header.length === 0 ||
      dateOnly ||
      Boolean(dateInfo && !dateInfo.single) ||
      line.bold ||
      line.size > bodySize * 1.12 ||
      nextIsDate ||
      (nextHasDate && titleLike && bullets.length > 0) ||
      (bullets.length > 0 && nextIsBullet) ||
      header.length >= 3

    if (startsNewEntry && (bullets.length > 0 || header.length >= 2 || dateOnly || line.bold)) {
      flush()
    }

    // A date on its own line belongs to the entry above when it sits directly
    // under a header (right-column layout).
    if (dateOnly && !bullets.length && header.length) {
      header.push(text)
      continue
    }

    header.push(text)

    // Guard: never let a header block grow past four lines.
    if (header.length > 4) {
      const extra = header.pop()
      if (extra) bullets.push(extra)
    }
    void prevLine
  }

  flush()
  return entries.filter((e) => e.title || e.organization || e.bullets.length)
}

/* ------------------------------------------------------------------ */
/*  Section-specific parsing                                           */
/* ------------------------------------------------------------------ */

function parseSkills(lines: PdfLine[]): Entry[] {
  const groups: Entry[] = []
  let loose: string[] = []

  for (const line of lines) {
    const text = stripBullet(line.text).replace(/\s{2,}/g, ' ').trim()
    if (!text) continue
    const colon = /^([A-Za-z][A-Za-z &/+.'-]{1,40}):\s*(.+)$/.exec(text)
    if (colon) {
      const tags = colon[2]
        .split(/[,;•·|/]|\s{2,}/)
        .map((t) => t.replace(/\.$/, '').trim())
        .filter((t) => t.length > 0 && t.length < 48)
      if (tags.length) {
        groups.push(newSkillGroup(colon[1].trim(), tags))
        continue
      }
    }
    // No label: treat the whole line as a list of skills.
    const tags = text
      .split(/[,;•·|]/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0 && t.length < 48)
    if (tags.length >= 2) loose.push(...tags)
    else if (tags.length === 1) loose.push(tags[0])
  }

  if (loose.length) {
    // Merge with an existing unlabelled group when there is one.
    const existing = groups.find((g) => g.title === '')
    if (existing) existing.tags.push(...loose)
    else groups.unshift(newSkillGroup('', loose))
  }

  for (const group of groups) {
    group.tags = Array.from(new Map(group.tags.map((t) => [t.toLowerCase(), t])).values())
  }
  return groups
}

function newSkillGroup(title: string, tags: string[]): Entry {
  return {
    id: uid('e'),
    title,
    organization: '',
    location: '',
    startDate: '',
    endDate: '',
    current: false,
    meta: '',
    link: '',
    bullets: [],
    tags,
  }
}

function parseSummary(lines: PdfLine[]): Entry[] {
  const text = lines
    .map((l) => stripBullet(l.text).trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (!text) return []
  return [{
    id: uid('e'), title: '', organization: '', location: '', startDate: '', endDate: '',
    current: false, meta: '', link: '', bullets: [text], tags: [],
  }]
}

function parseLoose(lines: PdfLine[]): Entry[] {
  // Certifications, awards, languages: often one item per line.
  const entries: Entry[] = []
  for (const line of lines) {
    const text = stripBullet(line.text).replace(/\s{2,}/g, ' ').trim()
    if (!text) continue
    const dates = extractDates(text)
    const body = stripDates(text)
    const parts = splitParts(body)
    if (parts.length >= 2) {
      entries.push({
        id: uid('e'), title: parts[0], organization: parts[1], location: '',
        startDate: dates?.start ?? '', endDate: dates?.end ?? '', current: dates?.current ?? false,
        meta: parts.slice(2).join(' — '), link: '', bullets: [], tags: [],
      })
    } else {
      entries.push({
        id: uid('e'), title: body || text, organization: '', location: '',
        startDate: dates?.start ?? '', endDate: dates?.end ?? '', current: dates?.current ?? false,
        meta: '', link: '', bullets: [], tags: [],
      })
    }
  }
  return entries
}

function parseLanguages(lines: PdfLine[]): Entry[] {
  const text = lines.map((l) => stripBullet(l.text)).join(' · ')
  const tags = text.split(/[,;•·|]/).map((t) => t.trim()).filter(Boolean)
  return tags.length ? [newSkillGroup('Languages', tags)] : []
}

/* ------------------------------------------------------------------ */
/*  Column detection                                                   */
/* ------------------------------------------------------------------ */

const CONTACT_HEADINGS = new Set([
  'contact', 'contact details', 'contact information', 'contact info',
  'personal details', 'personal information', 'details', 'reach me',
])

interface ColumnLayout {
  main: PdfLine[]
  side: PdfLine[] | null
}

const sortColumn = (arr: PdfLine[]): PdfLine[] =>
  arr.slice().sort((a, b) => a.page - b.page || b.y - a.y)

const wordCountOf = (arr: PdfLine[]): number =>
  arr.reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0)

/**
 * Splits a page into a main column and an optional sidebar.
 *
 * Looks for the widest empty gutter between left edges. A single-column resume
 * with indented bullets produces a small gap (well under 60pt), so it stays
 * whole — this only triggers on real two-column layouts.
 */
function detectColumns(lines: PdfLine[]): ColumnLayout | null {
  if (lines.length < 10) return null
  const xs = lines.map((l) => l.x).sort((a, b) => a - b)
  let bestGap = 0
  let split = 0
  for (let i = 1; i < xs.length; i++) {
    const gap = xs[i] - xs[i - 1]
    if (gap > bestGap) {
      bestGap = gap
      split = (xs[i] + xs[i - 1]) / 2
    }
  }
  if (bestGap < 60) return null

  const left = lines.filter((l) => l.x < split)
  const right = lines.filter((l) => l.x >= split)
  const minCount = Math.max(6, lines.length * 0.15)
  if (left.length < minCount || right.length < minCount) return null

  // Real columns run in parallel down the page. A table with one two-cell row
  // also produces two x-clusters, so measure overlap in horizontal bands and
  // require most bands to contain text on both sides.
  const bandSize = 40
  const bands = new Map<number, { left: boolean; right: boolean }>()
  for (const line of lines) {
    const key = Math.round(line.y / bandSize)
    const band = bands.get(key) ?? { left: false, right: false }
    if (line.x < split) band.left = true
    else band.right = true
    bands.set(key, band)
  }
  const both = [...bands.values()].filter((b) => b.left && b.right).length
  if (bands.size === 0 || both / bands.size < 0.45) return null

  return wordCountOf(right) >= wordCountOf(left)
    ? { main: sortColumn(right), side: sortColumn(left) }
    : { main: sortColumn(left), side: sortColumn(right) }
}

/* ------------------------------------------------------------------ */
/*  Column parsing                                                     */
/* ------------------------------------------------------------------ */

interface ColumnResult {
  header: PdfLine[]
  sections: Section[]
  reports: SectionReport[]
  bullets: number
  headingCount: number
}

function parseColumn(lines: PdfLine[], bodySize: number): ColumnResult {
  const headingIdx: { index: number; kind: SectionKind; title: string; x: number; y: number }[] = []

  lines.forEach((line, index) => {
    const text = line.text.trim()
    if (!text || isBulletLine(line)) return
    if (line.size > bodySize * 1.3) return // the name/title block is not a section
    if (EMAIL_RE.test(text) || PHONE_RE.test(text)) return

    const norm = normaliseHeading(text)
    if (CONTACT_HEADINGS.has(norm)) return

    const alias = HEADING_ALIASES[norm]
    if (alias) {
      headingIdx.push({ index, kind: alias, title: text, x: line.x, y: line.y })
      return
    }

    // Custom heading: ALL CAPS, short, no digits, with breathing room above.
    // A line that continues a bullet is never a heading, whatever its case.
    const prev = lines[index - 1]
    if (prev && isBulletLine(prev)) return
    const gapBefore = prev && prev.page === line.page ? prev.y - line.y : 99
    const caps = text === text.toUpperCase() && /[A-Z]/.test(text)
    const short = text.length <= 42 && text.split(/\s+/).length <= 6
    if (caps && short && !/\d/.test(text) && text.length > 3 && gapBefore > bodySize * 0.7) {
      headingIdx.push({ index, kind: 'custom', title: text, x: line.x, y: line.y })
    }
  })

  const header = lines.slice(0, headingIdx.length ? headingIdx[0].index : 0)
  if (!headingIdx.length) header.push(...lines.slice(0, 4))

  const sections: Section[] = []
  const reports: SectionReport[] = []
  let bullets = 0

  const addSection = (kind: SectionKind, title: string, body: PdfLine[]) => {
    const clean = body.filter((l) => l.text.trim())
    if (!clean.length) return
    let entries: Entry[] = []

    switch (kind) {
      case 'summary':
        entries = parseSummary(clean)
        break
      case 'skills':
        entries = parseSkills(clean)
        break
      case 'languages':
        entries = parseLanguages(clean)
        break
      case 'certifications':
      case 'awards':
        entries = parseLoose(clean)
        break
      default:
        entries = parseEntries(clean, bodySize, kind)
    }

    if (!entries.length) entries = parseLoose(clean)

    const bodyBullets = entries.reduce((n, e) => n + e.bullets.length, 0)
    bullets += bodyBullets
    reports.push({
      title,
      kind,
      entries: entries.length,
      bullets: bodyBullets,
      words: wordCountOf(clean),
    })
    sections.push({
      id: uid('s'),
      kind,
      title: titleCaseHeading(title, kind),
      visible: true,
      layout: 'stacked',
      entries,
    })
  }

  for (let i = 0; i < headingIdx.length; i++) {
    const current = headingIdx[i]
    const next = headingIdx[i + 1]

    // Side-by-side headings (typical of table layouts: Education | Certifications)
    // share a baseline. Split the body between them by x proximity.
    if (next && Math.abs(next.y - current.y) < bodySize * 0.85) {
      const end = headingIdx[i + 2]?.index ?? lines.length
      // Start after the later of the two heading lines so neither heading
      // becomes content of the other.
      const body = lines.slice(Math.max(current.index, next.index) + 1, end)
      const left: PdfLine[] = []
      const right: PdfLine[] = []
      for (const line of body) {
        if (Math.abs(line.x - current.x) <= Math.abs(line.x - next.x)) left.push(line)
        else right.push(line)
      }
      addSection(current.kind, current.title, left)
      addSection(next.kind, next.title, right)
      i++
      continue
    }

    const end = next ? next.index : lines.length
    addSection(current.kind, current.title, lines.slice(current.index + 1, end))
  }

  return { header, sections, reports, bullets, headingCount: headingIdx.length }
}

const SECTION_ORDER: SectionKind[] = [
  'summary', 'experience', 'education', 'skills', 'projects',
  'certifications', 'awards', 'publications', 'languages', 'custom',
]

/** Merges sidebar sections into the main flow, combining same-kind sections. */
function mergeSections(primary: Section[], secondary: Section[]): Section[] {
  const merged: Section[] = primary.map((s) => ({ ...s, entries: [...s.entries] }))
  for (const section of secondary) {
    const existing = merged.find((s) => s.kind === section.kind)
    if (existing) {
      existing.entries = [...existing.entries, ...section.entries]
    } else {
      merged.push({ ...section, entries: [...section.entries] })
    }
  }
  return merged.sort(
    (a, b) => SECTION_ORDER.indexOf(a.kind) - SECTION_ORDER.indexOf(b.kind),
  )
}

/* ------------------------------------------------------------------ */
/*  Contact block                                                      */
/* ------------------------------------------------------------------ */

function contactParts(line: string): string[] {
  return line
    .split(/\s*\|\s*|\s+·\s+|\s+•\s+|\s{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function parseContact(headerLines: PdfLine[], allLines: PdfLine[]): { profile: Profile; found: ImportReport['contact'] } {
  const headerText = headerLines.map((l) => l.text).join('\n')
  const fullText = allLines.map((l) => l.text).join('\n')
  const searchText = headerText || fullText.slice(0, 600)

  const email = (EMAIL_RE.exec(searchText) ?? EMAIL_RE.exec(fullText))?.[0] ?? ''
  const emailStripped = (text: string) => text.replace(new RegExp(EMAIL_RE.source, 'gi'), ' ')

  const phoneRaw =
    (PHONE_RE.exec(emailStripped(searchText)) ??
      PHONE_RE.exec(emailStripped(fullText)))?.[0] ?? ''
  const phone = phoneRaw.trim()

  const linkedin = LINKEDIN_RE.exec(fullText)?.[0] ?? ''
  const github = GITHUB_RE.exec(fullText)?.[0] ?? ''
  const urls = (emailStripped(fullText).match(URL_RE) ?? [])
    .map((u) => u.replace(/[.,;)]+$/, ''))
    .filter((u) => !/@/.test(u) && !/linkedin\.com|github\.com/i.test(u) && /\.[a-z]{2,}/i.test(u))
  const website = urls[0] ?? ''

  // ---- name: the largest type in the header, joining stacked first/last names
  const candidates = headerLines.filter((line) => {
    const t = line.text.trim()
    if (!t || t.length > 60) return false
    if (/@|https?:\/\/|www\.|linkedin|github/i.test(t)) return false
    if (/\d{3,}/.test(t)) return false
    if (BULLET_RE.test(t)) return false
    return t.split(/\s+/).length <= 6
  })
  const maxSize = Math.max(0, ...candidates.map((c) => c.size))
  const bigCandidates = candidates.filter((c) => c.size >= maxSize * 0.92)
  let name = ''
  if (bigCandidates.length) {
    const first = bigCandidates[0]
    const parts = [first.text.trim()]
    // "Siti" / "Nurhaliza" stacked on consecutive lines is one name.
    for (const next of bigCandidates.slice(1)) {
      const adjacent = Math.abs(next.y - first.y) <= maxSize * 1.8
      const short = next.text.trim().split(/\s+/).length <= 2
      const combined = [...parts, next.text.trim()].join(' ')
      if (adjacent && short && combined.length <= 42 && !/@|\d/.test(next.text)) {
        parts.push(next.text.trim())
        if (combined.split(/\s+/).length >= 4) break
      }
    }
    name = parts.join(' ').replace(/\s{2,}/g, ' ').trim()
  } else if (headerLines.length) {
    name = headerLines[0].text.trim()
  }

  const headlineLine = headerLines.find(
    (line) => line.text.trim() !== name && line.size < maxSize * 0.98 && !EMAIL_RE.test(line.text) && !PHONE_RE.test(line.text),
  )
  const headline = headlineLine ? headlineLine.text.replace(/\s{2,}/g, ' ').trim() : ''

  // ---- location
  // 1) the fragment immediately after the phone number, 2) a header line that is
  // nothing but a place, 3) any place-shaped fragment on the contact line.
  let location = ''
  for (const line of headerLines) {
    const parts = contactParts(line.text)
    const phoneIndex = parts.findIndex((part) => PHONE_RE.test(part) && part.replace(/\D/g, '').length >= 8)
    if (phoneIndex >= 0) {
      for (const part of parts.slice(phoneIndex + 1)) {
        const clean = emailStripped(part).replace(/^[|·•\s]+/, '').trim()
        if (looksLikePlace(clean) && !/@|linkedin|github|https?:/i.test(clean)) {
          location = clean
          break
        }
      }
    }
    if (location) break
  }
  if (!location) {
    for (const line of headerLines) {
      const whole = line.text.trim()
      if (looksLikePlace(whole) && whole.split(/\s+/).length <= 4) {
        location = whole
        break
      }
    }
  }
  if (!location) {
    for (const line of headerLines) {
      if (!EMAIL_RE.test(line.text) && !PHONE_RE.test(line.text)) continue
      for (const part of contactParts(line.text)) {
        const clean = emailStripped(part).trim()
        if (looksLikePlace(clean)) {
          location = clean
          break
        }
      }
      if (location) break
    }
  }

  const profile: Profile = {
    fullName: name,
    headline,
    email,
    phone,
    location,
    website,
    linkedin,
    github,
    extras: [],
  }

  return {
    profile,
    found: {
      name: Boolean(name) && name.split(/\s+/).length >= 2,
      email: Boolean(email),
      phone: phone.replace(/\D/g, '').length >= 8,
      location: Boolean(location),
      links: [linkedin, github, website].filter(Boolean).length,
    },
  }
}

/* ------------------------------------------------------------------ */
/*  Main entry point                                                   */
/* ------------------------------------------------------------------ */

export function parseResumeFromText(
  input: PdfTextResult,
  options: { label?: string; fileName?: string } = {},
): ParsedResume {
  const warnings: string[] = []
  const lines = mergeHyphenation(input.lines.filter((l) => !isArtifact(l.text)))

  if (!lines.length || input.chars < 40) {
    return {
      resume: emptyResume(options.label),
      report: {
        pages: input.pages,
        chars: input.chars,
        sections: [],
        contact: { name: false, email: false, phone: false, location: false, links: 0 },
        warnings: [
          'This PDF has no extractable text — it is probably a scan or an image export.',
          'Re-export it from the original document, or run OCR first, then import again.',
        ],
        confidence: 0,
      },
    }
  }

  const sizes = lines.map((l) => l.size).filter((s) => s > 0)
  const bodySize = median(sizes) || 10

  const columns = detectColumns(lines)
  const mainResult = parseColumn(columns ? columns.main : sortColumn(lines), bodySize)
  const sideResult = columns?.side ? parseColumn(columns.side, bodySize) : null

  const sections = sideResult
    ? mergeSections(mainResult.sections, sideResult.sections)
    : mainResult.sections

  const headingCount = mainResult.headingCount + (sideResult?.headingCount ?? 0)
  const maxBullets = Math.max(mainResult.bullets, sideResult?.bullets ?? 0)

  // Header lines from both columns, top of page first.
  const headerLines = [...mainResult.header, ...(sideResult?.header ?? [])]
    .sort((a, b) => a.page - b.page || b.y - a.y)

  const contact = parseContact(headerLines, sortColumn(lines))

  if (headingCount === 0) {
    warnings.push('No standard section headings were found, so the text was imported as one block. Split it into sections afterwards.')
  }

  if (!sections.length) {
    const entries: Entry[] = splitBullets(lines.map((l) => l.text).join('\n')).map((chunk) => ({
      id: uid('e'), title: '', organization: '', location: '', startDate: '', endDate: '',
      current: false, meta: '', link: '', bullets: [chunk], tags: [],
    }))
    sections.push({
      id: uid('s'), kind: 'custom', title: 'Imported Content', visible: true, layout: 'stacked', entries,
    })
  }

  // ---- warnings -----------------------------------------------------
  const expSection = sections.find((s) => s.kind === 'experience')
  if (expSection) {
    const noDates = expSection.entries.filter((e) => !e.startDate).length
    if (noDates > 0 && noDates >= expSection.entries.length / 2) {
      warnings.push(`${noDates} of ${expSection.entries.length} roles have no dates — add them so the ATS can compute experience.`)
    }
    if (expSection.entries.every((e) => e.bullets.length === 0)) {
      warnings.push('No bullets were detected under Experience; descriptions may have been read as separate entries.')
    }
  }
  if (!contact.found.email) warnings.push('No email address was found. Add one before applying.')
  if (!contact.found.phone) warnings.push('No phone number was found.')
  if (columns) {
    warnings.push('Two-column layout detected. Sidebar sections were merged into the main flow — check the section order.')
  }
  if (maxBullets === 0 && sections.length > 2) {
    warnings.push('No bullet points were detected — achievement lines may have merged into titles.')
  }

  const confidence = Math.max(
    0,
    Math.min(
      1,
      (headingCount >= 3 ? 0.45 : headingCount === 2 ? 0.3 : headingCount === 1 ? 0.15 : 0) +
        (contact.found.email ? 0.2 : 0) +
        (contact.found.phone ? 0.1 : 0) +
        (maxBullets >= 3 ? 0.2 : maxBullets > 0 ? 0.1 : 0) +
        (expSection ? 0.05 : 0),
    ),
  )

  const resume: Resume = {
    id: uid('r'),
    label: options.label ?? (options.fileName ? options.fileName.replace(/\.pdf$/i, '') : 'Imported resume'),
    updatedAt: Date.now(),
    profile: contact.profile,
    sections,
    theme: { ...DEFAULT_THEME },
    target: { role: '', level: '', company: '', jobDescription: '' },
  }

  const reports: SectionReport[] = [
    ...mainResult.reports,
    ...(sideResult?.reports ?? []),
  ].sort((a, b) => SECTION_ORDER.indexOf(a.kind) - SECTION_ORDER.indexOf(b.kind))

  return {
    resume,
    report: {
      pages: input.pages,
      chars: input.chars,
      sections: reports,
      contact: contact.found,
      warnings,
      confidence,
    },
  }
}

function emptyResume(label?: string): Resume {
  return {
    id: uid('r'),
    label: label ?? 'Imported resume',
    updatedAt: Date.now(),
    profile: {
      fullName: '', headline: '', email: '', phone: '', location: '',
      website: '', linkedin: '', github: '', extras: [],
    },
    sections: [],
    theme: { ...DEFAULT_THEME },
    target: { role: '', level: '', company: '', jobDescription: '' },
  }
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function titleCaseHeading(raw: string, kind: SectionKind): string {
  const canonical: Partial<Record<SectionKind, string>> = {
    summary: 'Professional Summary',
    experience: 'Professional Experience',
    education: 'Education',
    skills: 'Skills',
    projects: 'Projects',
    certifications: 'Certifications',
    awards: 'Awards & Honours',
    publications: 'Publications',
    languages: 'Languages',
  }
  if (canonical[kind]) return canonical[kind]!
  const lower = raw.toLowerCase()
  return lower.replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

export { normaliseDateInput }
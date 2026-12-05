import {
  AlignmentType, BorderStyle, Document, HeadingLevel, Packer, Paragraph, TabStopType, TextRun,
} from 'docx'
import type { Resume, Section } from '../types'
import { FONT_STACK } from './defaults'
import { entryDates, resumePlainText, visibleSections } from './text'
import { downloadBlob, slugify } from './utils'

const MM_TO_TWIP = 56.6929

/** Word font names, not CSS stacks — Word resolves these by family. */
const DOCX_FONT: Record<string, string> = {
  sans: 'Calibri',
  arial: 'Arial',
  calibri: 'Calibri',
  segoe: 'Segoe UI',
  verdana: 'Verdana',
  tahoma: 'Tahoma',
  trebuchet: 'Trebuchet MS',
  serif: 'Georgia',
  georgia: 'Georgia',
  garamond: 'Garamond',
  times: 'Times New Roman',
  cambria: 'Cambria',
}

const hex = (color: string): string => color.replace('#', '').toUpperCase()

export function buildDocx(resume: Resume): Document {
  const theme = resume.theme
  const pageW = (theme.pageSize === 'LETTER' ? 8.5 * 1440 : 210 * MM_TO_TWIP)
  const marginX = theme.marginX * MM_TO_TWIP
  const contentW = pageW - marginX * 2
  const font = DOCX_FONT[theme.font] ?? 'Calibri'
  const base = theme.fontSize * 2
  const accent = hex(theme.accent)
  const textHex = hex(theme.textColor)
  const muted = hex(theme.mutedColor)
  const children: Paragraph[] = []

  const run = (text: string, opts: { bold?: boolean; italics?: boolean; size?: number; color?: string; caps?: boolean; spacing?: number } = {}) =>
    new TextRun({
      text,
      bold: opts.bold,
      italics: opts.italics,
      size: opts.size ?? base,
      color: opts.color ?? textHex,
      allCaps: opts.caps,
      font,
      characterSpacing: opts.spacing,
    })

  const p = (runs: TextRun[], opts: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number; border?: boolean; tabStops?: { type: (typeof TabStopType)[keyof typeof TabStopType]; position: number }[] } = {}) =>
    new Paragraph({
      children: runs,
      alignment: opts.align,
      spacing: { before: opts.before ?? 0, after: opts.after ?? 0 },
      tabStops: opts.tabStops,
      border: opts.border
        ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: accent, space: 2 } }
        : undefined,
    })

  const align = theme.headerAlign === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT

  // ── Header ────────────────────────────────────────────────────────
  if (resume.profile.fullName.trim()) {
    children.push(p([run(resume.profile.fullName.trim(), { bold: true, size: theme.nameSize * 2, color: accent, caps: theme.uppercaseName })], { align, after: 40 }))
  }
  if (theme.showHeadline && resume.profile.headline.trim()) {
    children.push(p([run(resume.profile.headline.trim(), { size: base + 2, color: muted })], { align, after: 60 }))
  }
  const contactParts = [
    resume.profile.email, resume.profile.phone, resume.profile.location,
    resume.profile.website, resume.profile.linkedin, resume.profile.github,
  ].map((v) => v.trim()).filter(Boolean)
  if (contactParts.length) {
    children.push(p(contactParts.map((part, i) => run(`${i ? '  |  ' : ''}${part}`, { size: base })), { align, after: 40 }))
  }
  for (const extra of resume.profile.extras) {
    if (extra.value.trim()) children.push(p([run(`${extra.label.trim()}: ${extra.value.trim()}`, { size: base, color: muted })], { align }))
  }

  // ── Sections ──────────────────────────────────────────────────────
  for (const section of visibleSections(resume)) {
    children.push(
      new Paragraph({
        children: [run(section.title, { bold: true, size: theme.headingSize * 2, color: theme.accentHeadings ? accent : textHex, caps: theme.headingCase === 'upper', spacing: theme.headingStyle === 'smallcaps' ? 30 : 0 })],
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 80 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB', space: 2 } },
      }),
    )
    children.push(...sectionParagraphs(section, resume, { run, p, base, muted, accent, contentW, font, textHex }))
  }

  const doc = new Document({
    creator: resume.profile.fullName || 'Resume Forge',
    title: resume.label,
    description: `Resume of ${resume.profile.fullName}`,
    styles: {
      default: {
        document: {
          run: { font, size: base, color: textHex },
          paragraph: { spacing: { line: Math.round(theme.lineHeight * 240), after: 0 } },
        },
        heading2: {
          run: { font, size: theme.headingSize * 2, bold: true, color: hex(theme.textColor) },
          paragraph: { spacing: { before: 200, after: 60 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: theme.pageSize === 'LETTER' ? { width: 12240, height: 15840 } : { width: 11906, height: 16838 },
            margin: {
              top: theme.marginY * MM_TO_TWIP,
              bottom: theme.marginY * MM_TO_TWIP,
              left: marginX,
              right: marginX,
            },
          },
        },
        children,
      },
    ],
  })

  return doc
}

export async function exportDocx(resume: Resume): Promise<void> {
  const blob = await Packer.toBlob(buildDocx(resume))
  downloadBlob(blob, `${slugify(resume.profile.fullName || resume.label)}-resume.docx`)
}

interface Ctx {
  run: (text: string, opts?: { bold?: boolean; italics?: boolean; size?: number; color?: string; caps?: boolean; spacing?: number }) => TextRun
  p: (runs: TextRun[], opts?: Record<string, unknown>) => Paragraph
  base: number
  muted: string
  accent: string
  contentW: number
  font: string
  textHex: string
}

function sectionParagraphs(section: Section, resume: Resume, ctx: Ctx): Paragraph[] {
  const out: Paragraph[] = []
  const { run, p, base, muted, contentW } = ctx
  const rightTab = { type: TabStopType.RIGHT, position: contentW }

  if (section.kind === 'summary') {
    const text = (section.entries[0]?.bullets ?? []).join(' ').trim()
    if (text) out.push(p([run(text)], { after: 40 }))
    return out
  }

  if (section.kind === 'skills' || section.kind === 'languages') {
    for (const entry of section.entries) {
      const tags = entry.tags.map((t) => t.trim()).filter(Boolean)
      if (!tags.length) continue
      const runs = entry.title.trim()
        ? [run(`${entry.title.trim()}: `, { bold: true }), run(tags.join(' · '))]
        : [run(tags.join(' · '))]
      out.push(p(runs, { after: 30 }))
    }
    return out
  }

  for (const entry of section.entries) {
    const dates = entryDates(entry, resume)
    // Certifications read best as one line; everything else splits title / employer
    // so the company is not repeated on the line below.
    const singleLine = section.kind === 'certifications' || section.kind === 'awards'
    if (entry.title.trim() || entry.organization.trim()) {
      const left = singleLine
        ? [entry.title.trim(), entry.organization.trim()].filter(Boolean).join(' — ')
        : entry.title.trim() || entry.organization.trim()
      out.push(p(
        dates ? [run(left, { bold: true }), run(`\t${dates}`, { color: muted, size: base - 1 })] : [run(left, { bold: true })],
        { tabStops: [rightTab], after: 20 },
      ))
    }
    const sub = singleLine
      ? entry.location.trim()
      : [entry.organization.trim(), entry.location.trim()].filter(Boolean).join(', ')
    const metaRuns: TextRun[] = []
    if (sub) metaRuns.push(run(sub, { italics: true, color: muted, size: base - 1 }))
    if (entry.meta.trim()) metaRuns.push(run(`${sub ? ' · ' : ''}${entry.meta.trim()}`, { color: muted, size: base - 1 }))
    if (metaRuns.length) out.push(p(metaRuns, { after: 40 }))
    for (const bullet of entry.bullets) {
      if (!bullet.trim()) continue
      out.push(new Paragraph({
        children: [run(bullet.trim())],
        bullet: { level: 0 },
        spacing: { after: 20 },
        indent: { left: 260, hanging: 140 },
      }))
    }
    out.push(p([run('')], { after: 20 }))
  }
  return out
}

export function exportPlainText(resume: Resume): void {
  const text = resumePlainText(resume)
  downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${slugify(resume.profile.fullName || resume.label)}-resume.txt`)
}

export function exportJson(resume: Resume): void {
  const payload = { app: 'resume-forge', version: 1, exportedAt: new Date().toISOString(), resume }
  downloadBlob(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `${slugify(resume.profile.fullName || resume.label)}-resume.json`,
  )
}

export function parseImportedJson(raw: string): Resume | null {
  try {
    const parsed = JSON.parse(raw)
    const candidate = parsed?.resume ?? parsed
    if (!candidate || typeof candidate !== 'object') return null
    if (!candidate.profile || !Array.isArray(candidate.sections) || !candidate.theme) return null
    return candidate as Resume
  } catch {
    return null
  }
}

export { FONT_STACK }

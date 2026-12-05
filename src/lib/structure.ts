import type { Resume, Section, SectionKind } from '../types'
import { blankEntry, blankSection } from './defaults'

export interface CoreSection {
  kind: SectionKind
  title: string
  role: string
  needs: string[]
}

/**
 * The four sections an ATS needs in order to file a resume. Everything else
 * (projects, certifications, languages) is optional polish.
 */
export const CORE_SECTIONS: CoreSection[] = [
  {
    kind: 'summary',
    title: 'Professional Summary',
    role: 'The first thing a recruiter reads, and a field many parsers treat as the headline block.',
    needs: [
      'Your level and role, worded like the job title',
      'Total years of experience',
      'Two or three skills from the job ad',
      'One measured result',
    ],
  },
  {
    kind: 'experience',
    title: 'Professional Experience',
    role: 'Carries most of the score and most of the keywords. Recruiters scan this first.',
    needs: [
      'Job title, worded the way the industry words it',
      'Company and city',
      'Start and end month',
      'Three to five bullets, each opening with a verb and containing a number',
    ],
  },
  {
    kind: 'education',
    title: 'Education',
    role: 'Filters look for a degree field even for senior candidates. One line is enough.',
    needs: ['Degree or programme', 'Institution', 'Graduation year'],
  },
  {
    kind: 'skills',
    title: 'Skills',
    role: 'Where keyword matching starts. Aim for 10–18 skills, grouped.',
    needs: [
      'A group name such as Languages, Platforms or Tools',
      'Skills spelled the way the job ad spells them',
    ],
  },
]

export const CORE_ORDER: SectionKind[] = CORE_SECTIONS.map((s) => s.kind)

/** Where a section sits relative to the core four; non-core sections sort last. */
function coreRank(kind: SectionKind): number {
  const index = CORE_ORDER.indexOf(kind)
  return index >= 0 ? index : 50
}

export function isCore(kind: SectionKind): boolean {
  return CORE_ORDER.includes(kind)
}

export function coreFor(kind: SectionKind): CoreSection | undefined {
  return CORE_SECTIONS.find((s) => s.kind === kind)
}

export type CoreState = 'missing' | 'hidden' | 'empty' | 'thin' | 'ready'

export interface CoreStatus extends CoreSection {
  state: CoreState
  note: string
  sectionId: string | null
  visible: boolean
}

function evaluate(section: Section | undefined, core: CoreSection): { state: CoreState; note: string } {
  if (!section) return { state: 'missing', note: 'Not on the resume' }
  if (!section.visible) return { state: 'hidden', note: 'Hidden from the PDF' }

  const entries = section.entries
  const bullets = entries.flatMap((e) => e.bullets.map((b) => b.trim()).filter(Boolean))

  switch (core.kind) {
    case 'summary': {
      const length = bullets.join(' ').length
      if (!length) return { state: 'empty', note: 'Nothing written yet' }
      if (length < 200) return { state: 'thin', note: `${length} characters — aim for 300–550` }
      return { state: 'ready', note: `${length} characters` }
    }
    case 'experience': {
      const roles = entries.filter((e) => e.title.trim() && (e.organization.trim() || e.bullets.some((b) => b.trim())))
      if (!roles.length) return { state: 'empty', note: 'No roles yet' }
      if (roles.length === 1) return { state: 'thin', note: 'One role — two or more read as a track record' }
      if (bullets.length < 3) return { state: 'thin', note: `${bullets.length} bullet${bullets.length === 1 ? '' : 's'} — add a few more` }
      return { state: 'ready', note: `${roles.length} roles · ${bullets.length} bullets` }
    }
    case 'education': {
      const withTitle = entries.find((e) => e.title.trim())
      const withOrg = entries.find((e) => e.organization.trim())
      if (!withTitle && !withOrg) return { state: 'empty', note: 'No qualification yet' }
      if (!withTitle) return { state: 'thin', note: 'Add the degree or programme name' }
      if (!withOrg) return { state: 'thin', note: 'Add the institution' }
      return { state: 'ready', note: entries.length > 1 ? `${entries.length} qualifications` : 'Complete' }
    }
    case 'skills': {
      const tags = entries.flatMap((e) => e.tags).filter((t) => t.trim())
      if (!tags.length) return { state: 'empty', note: 'No skills yet' }
      if (tags.length < 6) return { state: 'thin', note: `${tags.length} skill${tags.length === 1 ? '' : 's'} — aim for 10–18` }
      return { state: 'ready', note: `${tags.length} skills` }
    }
    default:
      return { state: 'ready', note: '' }
  }
}

export function coreStatus(resume: Resume): CoreStatus[] {
  return CORE_SECTIONS.map((core) => {
    const section = resume.sections.find((s) => s.kind === core.kind)
    const { state, note } = evaluate(section, core)
    return {
      ...core,
      state,
      note,
      sectionId: section?.id ?? null,
      visible: section?.visible ?? false,
    }
  })
}

export function missingCore(resume: Resume): CoreSection[] {
  return coreStatus(resume)
    .filter((s) => s.state === 'missing')
    .map(({ kind, title, role, needs }) => ({ kind, title, role, needs }))
}

/** A starter section for a restored core kind: one blank entry, ready to type into. */
export function starterSection(kind: SectionKind): Section {
  const section = blankSection(kind)
  if (kind === 'summary') section.entries = [{ ...blankEntry('summary'), bullets: [''] }]
  if (kind === 'skills') section.entries = [{ ...blankEntry('skills'), title: 'Core Skills', tags: [] }]
  return section
}

/**
 * Adds any missing core sections in their canonical position, without touching
 * the sections already on the resume.
 */
export function withCoreSections(sections: Section[], only?: SectionKind, reveal = false): Section[] {
  const next = sections.map((s) =>
    reveal && isCore(s.kind) && (!only || s.kind === only) ? { ...s, visible: true } : s,
  )
  for (const kind of only ? [only] : CORE_ORDER) {
    if (next.some((s) => s.kind === kind)) continue
    const section = starterSection(kind)
    // Slot it in after the last core section that should come before it. This never
    // reorders what the user already arranged, but keeps the core four adjacent.
    let at = 0
    next.forEach((s, i) => {
      if (coreRank(s.kind) < coreRank(kind)) at = i + 1
    })
    next.splice(at, 0, section)
  }
  return next
}

/** 0–4, how many of the core sections are actually ready. */
export function skeletonScore(resume: Resume): number {
  return coreStatus(resume).filter((s) => s.state === 'ready').length
}

export const STATE_LABEL: Record<CoreState, string> = {
  missing: 'missing',
  hidden: 'hidden',
  empty: 'empty',
  thin: 'needs work',
  ready: 'ready',
}

/**
 * Core resume data model.
 * Deliberately flat and plain-text based: every field here maps to a single
 * text run in the PDF, which is what keeps the output parseable by an ATS.
 */

export type SectionKind =
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'certifications'
  | 'awards'
  | 'publications'
  | 'languages'
  | 'custom'

export interface Entry {
  id: string
  /** Role, degree, project name, publication title … */
  title: string
  /** Company, institution, publisher … */
  organization: string
  location: string
  /** "2021-03" (preferred) or free text like "Spring 2020" */
  startDate: string
  endDate: string
  current: boolean
  /** GPA, tech stack, journal reference … rendered after the org line */
  meta: string
  link: string
  bullets: string[]
  /** Used by skills/languages sections (grouped chip lists) */
  tags: string[]
}

export interface Section {
  id: string
  kind: SectionKind
  title: string
  visible: boolean
  entries: Entry[]
  /** Only meaningful for skills/languages */
  layout: 'inline' | 'stacked'
}

export interface Profile {
  fullName: string
  headline: string
  email: string
  phone: string
  location: string
  website: string
  linkedin: string
  github: string
  extras: { id: string; label: string; value: string }[]
}

export type FontId =
  | 'sans'
  | 'arial'
  | 'calibri'
  | 'segoe'
  | 'verdana'
  | 'tahoma'
  | 'trebuchet'
  | 'serif'
  | 'georgia'
  | 'garamond'
  | 'times'
  | 'cambria'

export type TemplateId = 'classic' | 'modern' | 'executive' | 'compact' | 'technical' | 'academic'

export type HeadingStyle = 'rule' | 'underline' | 'plain' | 'bar' | 'block' | 'smallcaps'

export interface Theme {
  template: TemplateId
  font: FontId
  fontSize: number
  lineHeight: number
  nameSize: number
  headingSize: number
  headingStyle: HeadingStyle
  headingCase: 'upper' | 'title' | 'none'
  pageSize: 'A4' | 'LETTER'
  marginX: number
  marginY: number
  accent: string
  textColor: string
  mutedColor: string
  headerAlign: 'left' | 'center'
  showHeadline: boolean
  bullet: 'disc' | 'dash' | 'square' | 'none'
  dateFormat: 'MMM YYYY' | 'MMMM YYYY' | 'MM/YYYY' | 'YYYY.MM' | 'YYYY'
  sectionGap: number
  entryGap: number
  bulletGap: number
  accentHeadings: boolean
  boldTitles: boolean
  italicMeta: boolean
  contactWrap: boolean
  uppercaseName: boolean
  nameLetterSpacing: number
  showSectionRules: boolean
  paperTint: string
  compactDates: boolean
}

export interface Target {
  role: string
  /** Seniority as an ad would name it: Intern, Junior, Mid-level, Senior, Lead, Principal. */
  level: string
  company: string
  jobDescription: string
}

export interface Resume {
  id: string
  label: string
  updatedAt: number
  profile: Profile
  sections: Section[]
  theme: Theme
  target: Target
  /** Scored to Malaysian conventions when 'MY'. Detected from the resume if absent. */
  region?: 'MY' | 'GLOBAL'
}

export interface AppState {
  resumes: Resume[]
  activeId: string
  lastSavedAt: number
}

export interface AtsIssue {
  id: string
  severity: 'critical' | 'warning' | 'tip'
  category: string
  title: string
  detail: string
  weight: number
  /** Optional deep link into the editor */
  jump?: { sectionId?: string; entryId?: string }
}

export interface AtsCategoryScore {
  id: string
  label: string
  score: number
  max: number
  note: string
}

export interface KeywordHit {
  term: string
  count: number
  matched: boolean
  partial: boolean
}

export interface AtsResult {
  score: number
  grade: string
  /** Which convention set produced this score. */
  region: 'MY' | 'GLOBAL'
  /** Points actually measurable — 74 without a job ad, 100 with one. */
  measuredMax: number
  summaryLine: string
  categories: AtsCategoryScore[]
  issues: AtsIssue[]
  stats: {
    words: number
    bullets: number
    quantifiedBullets: number
    actionBullets: number
    pages: number
    avgBulletChars: number
    roles: number
    skills: number
    yearsExperience: number
  }
  keywords: {
    available: boolean
    required: KeywordHit[]
    coverage: number
    missing: KeywordHit[]
  }
}

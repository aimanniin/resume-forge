import type { AtsCategoryScore, AtsIssue, AtsResult, Entry, Resume } from '../types'
import { analyseKeywords } from './keywords'
import {
  CGPA_RE, IC_RE, PRIVATE_FIELDS, US_SPELLINGS, WORK_STATUS_RE,
  checkMalaysianLocation, checkMalaysianPhone, checkLanguages, detectRegion, findQualification, type Region,
} from './malaysia'
import { resumePlainText, visibleSections } from './text'
import { formatDate, wordCount } from './utils'

/* ------------------------------------------------------------------ */
/*  Language resources                                                 */
/* ------------------------------------------------------------------ */

export const ACTION_VERBS = new Set(
  `accelerated achieved acquired adapted administered advanced advised advocated analysed analyzed architected
  audited authored automated balanced benchmarked built budgeted calculated centralised centralized championed
  coached collaborated collected commissioned communicated compiled completed composed computed conceptualised
  conceptualized conducted configured consolidated constructed consulted contracted converted coordinated
  created cultivated customised customized cut debugged decentralised decreased defined delivered deployed
  designed developed devised diagnosed directed discovered documented doubled drafted drove earned edited
  educated eliminated enabled engineered enhanced established evaluated examined executed expanded expedited
  facilitated finalised finalized forecast formulated founded generated governed grew guided halved handled
  headed hired identified implemented improved increased influenced informed initiated innovated inspected
  installed instructed integrated introduced invented investigated launched led leveraged streamlined lowered
  maintained managed mapped marketed maximised maximized measured mediated mentored migrated mobilised mobilised
  modeled modernised modernized monitored negotiated operated optimised optimized orchestrated organised organized
  outran overcame oversaw owned partnered performed pioneered planned prepared presented prevented prioritised
  prioritized produced programmed projected promoted proposed prototyped provided published quadrupled quantified
  ran reached reclaimed recommended reconciled recruited redesigned reduced refactored refined regulated
  reinforced released remediated removed renegotiated reorganised reorganized repaired replaced researched
  resolved restructured retrained revamped reviewed revised saved scaled scheduled scoped secured shaped shipped
  simplified simulated sold sourced spearheaded sponsored staffed standardised standardized steered stimulated
  strategised strategized strengthened structured studied submitted succeeded supervised supported surpassed
  surveyed sustained synthesised synthesized taught tested tracked trained transformed translated tripled
  troubleshot uncovered unified upgraded validated verified won wrote used set made kept held paid sent met got
  put took gave found told brought bought chose saw dealt thought contributed backed rolled came went said begun
  became spoke stood heard felt lost rose sought threw wore fed fought referred occurred preferred controlled
  committed admitted submitted rebuilt oversaw driven shown chosen`
    .split(/\s+/)
    .filter(Boolean),
)

export const WEAK_OPENERS = [
  'responsible for', 'duties included', 'duties:', 'worked on', 'worked with', 'helped', 'helped with',
  'assisted', 'assisted in', 'assisted with', 'participated in', 'involved in', 'was tasked with',
  'tasked with', 'in charge of', 'involved', 'exposure to', 'familiar with', 'part of a team',
]

export const BUZZWORDS = [
  'team player', 'hard worker', 'hard-working', 'detail-oriented', 'detail oriented', 'results-driven',
  'results driven', 'go-getter', 'self-starter', 'self starter', 'think outside the box', 'synergy',
  'dynamic', 'proactive', 'passionate', 'excellent communication skills', 'proven track record',
  'wide range of', 'various', 'great communication', 'people person', 'multitasker', 'guru', 'ninja',
  'rockstar', 'hustler', 'wear many hats', 'hit the ground running',
]

const TYPOS: Record<string, string> = {
  teh: 'the', recieve: 'receive', recieved: 'received', seperate: 'separate', seperated: 'separated',
  definately: 'definitely', occured: 'occurred', occuring: 'occurring', sucessful: 'successful',
  succesful: 'successful', successfull: 'successful', managment: 'management', mangement: 'management',
  enviroment: 'environment', enviroments: 'environments', adress: 'address', acheive: 'achieve',
  acheived: 'achieved', calender: 'calendar', comitted: 'committed', commited: 'committed',
  concious: 'conscious', existance: 'existence', experiance: 'experience', experianced: 'experienced',
  familar: 'familiar', finaly: 'finally', goverment: 'government', gaurantee: 'guarantee',
  independant: 'independent', intrested: 'interested', knowlege: 'knowledge', langauge: 'language',
  maintainance: 'maintenance', neccessary: 'necessary', necesary: 'necessary', occassion: 'occasion',
  paralel: 'parallel', performace: 'performance', personel: 'personnel', prefered: 'preferred',
  priviledge: 'privilege', proffesional: 'professional', responsability: 'responsibility',
  severel: 'several', sucess: 'success', superviser: 'supervisor', technolgy: 'technology',
  thier: 'their', ture: 'true', untill: 'until', wich: 'which', writting: 'writing',
  accomodate: 'accommodate', aditional: 'additional', agressive: 'aggressive', aquire: 'acquire',
  arguement: 'argument', begining: 'beginning', beleive: 'believe', carrer: 'career', collegue: 'colleague',
  collague: 'colleague', enviromental: 'environmental', excellant: 'excellent', existant: 'existent',
  grammer: 'grammar', harrass: 'harass', imediately: 'immediately', irregardless: 'regardless',
  liason: 'liaison', noticable: 'noticeable', oportunity: 'opportunity', persue: 'pursue',
  posession: 'possession', preceed: 'precede', proffesion: 'profession', reccomend: 'recommend',
  refered: 'referred', relevent: 'relevant', reponsible: 'responsible', sence: 'sense',
  sincerly: 'sincerely', strenght: 'strength', supress: 'suppress', tommorow: 'tomorrow',
  usefull: 'useful', wierd: 'weird', withing: 'within', yeras: 'years', languges: 'languages',
}

export const PRONOUN_RE = /\b(i|me|my|mine|myself|we|our|ours)\b/i
const SOFT_SKILLS = new Set([
  'communication', 'teamwork', 'leadership', 'problem solving', 'problem-solving', 'time management',
  'hard working', 'hardworking', 'adaptability', 'creativity', 'critical thinking', 'interpersonal',
  'organisation', 'organization', 'punctual', 'friendly', 'positive attitude', 'flexible',
])

/* ------------------------------------------------------------------ */
/*  Text extraction helpers                                            */
/* ------------------------------------------------------------------ */

interface BulletRef {
  text: string
  entry: Entry
  sectionId: string
}

function allBullets(resume: Resume): BulletRef[] {
  const out: BulletRef[] = []
  for (const section of resume.sections) {
    if (!section.visible || section.kind === 'summary') continue
    for (const entry of section.entries) {
      for (const b of entry.bullets) {
        if (b.trim()) out.push({ text: b.trim(), entry, sectionId: section.id })
      }
    }
  }
  return out
}

function summaryText(resume: Resume): string {
  const s = resume.sections.find((x) => x.kind === 'summary' && x.visible)
  if (!s) return ''
  return (s.entries[0]?.bullets ?? []).join(' ').trim()
}

/** Raw "does this text carry any digit" test — used by the invent-guard in ai.ts. */
export const QUANTIFIED_RE = /(\d|%|\$|RM|USD|€|£|#\s*\d)/

/**
 * Real quantity detection. A bullet only counts as quantified when the number
 * measures something: a percentage, money, a scale (12k, 3.1m, 2x), a grouped
 * count (1,200) or a count of things. Years ("2024"), version numbers
 * ("React 18", "Python 3.11", "v2") and decimals are not results, so they are
 * stripped before the test — otherwise every tech bullet scores as quantified.
 */
const YEAR_RE = /\b(19|20)\d{2}\b/g
const VERSION_WORD_RE = /\b(version|ver|v|release|runner|build|edition)\s*\.?\s*\d+(\.\d+)*\b/gi
const TECH_VERSION_RE = /\b(react|reactjs|angular|vue|svelte|next\.?js|nuxt|node|nodejs|npm|python|django|flask|fastapi|java|spring|kotlin|swift|php|laravel|symfony|ruby|rails|golang|rust|dotnet|typescript|javascript|eslint|prettier|webpack|vite|babel|jest|vitest|mocha|cypress|playwright|selenium|docker|kubernetes|k8s|terraform|ansible|jenkins|postgres|postgresql|mysql|mariadb|mongodb|redis|kafka|graphql|android|ios|flutter|dart|xcode|figma|jira|salesforce|sap|oracle|excel|linux|ubuntu|macos|aws|azure|gcp)\s+v?\d+(\.\d+)*\b/gi
// Note: "%" is matched without a trailing \b — a word boundary can never
// follow a non-word character at end of line, which silently dropped "38%".
const UNIT_RE = /(\d+(\.\d+)?\s*(%|percent))|(\d+(\.\d+)?\s*(x|×|k|m|bn|req|rps|qps|ms|gb|mb|tb)\b)|((rm|myr|usd|sgd|idr|eur|gbp|\$|€|£)\s?\d)/i
const GROUPED_RE = /\b\d{1,3}(,\d{3})+\b/
const COUNT_NOUN_RE = /\b\d+\s+(users?|customers?|clients?|accounts?|payments?|transactions?|orders?|requests?|downloads?|installs?|visits?|leads?|staff|employees?|people|persons?|engineers?|developers?|designers?|markets?|countries|regions?|teams?|stores?|branches?|outlets?|students?|tickets?|hours?|days?|weeks?|months?|minutes?|seconds?|screens?|pages?|records?|partners?|vendors?|suppliers?|projects?|releases?|deployments?|incidents?|bugs?|tests?|lines?|repos(?:itories)?|apps?)\b/i

export function isQuantified(text: string): boolean {
  // Years go first: COUNT_NOUN would otherwise read "2023 release" as "2023
  // releases", and every bullet that names a year would score as measured.
  const text2 = text.replace(YEAR_RE, ' ')
  if (UNIT_RE.test(text2)) return true
  if (GROUPED_RE.test(text2)) return true
  if (COUNT_NOUN_RE.test(text2)) return true
  const stripped = text2
    .replace(TECH_VERSION_RE, ' ')
    .replace(VERSION_WORD_RE, ' ')
    .replace(/\b\d+\.\d+\b/g, ' ')
    .replace(/\b[a-z]+\.(js|ts|net|io)\b/gi, ' ')
  // What is left must still measure something: a number with a unit of time or
  // size ("120ms", "40gb"), or a bare count long enough to be a figure rather
  // than a version fragment ("450", "1200"). A leftover two-digit number is
  // usually "Node 16 to 20", not a result.
  return /\b\d{2,}\s*(ms|s|secs?|mins?|minutes?|hrs?|hours?|gb|mb|kb|tb|reqs?|rps|qps)\b/i.test(stripped)
    || /\b\d{3,}\b/.test(stripped)
}

/**
 * True when a bullet opener reads as a past-tense action verb.
 * Handles prefixed forms (Rebuilt → built), inflections and the large
 * family of regular -ed verbs, which is what most real bullets use.
 */
/**
 * Adjectives that end in -ed and are not actions. Without this list
 * "Skilled in…", "Experienced with…" and "Interested in…" read as action verbs.
 */
const ED_NOT_VERB = new Set([
  'based', 'skilled', 'experienced', 'interested', 'certified', 'qualified', 'talented', 'dedicated',
  'motivated', 'oriented', 'related', 'detailed', 'embedded', 'acquainted', 'accustomed', 'versed',
  'proficient', 'versed', 'familiarised', 'exposed', 'blessed', 'aged', 'red', 'need', 'seed', 'speed',
  'passionate', 'seasoned', 'rounded', 'groomed', 'wellrounded', 'selftaught', 'driven',
])

export function isActionVerb(word: string): boolean {
  const w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!w) return false
  if (ED_NOT_VERB.has(w)) return false
  if (ACTION_VERBS.has(w)) return true
  const stripped = w.replace(/^(re|un|over|under|co|de|pre|up)/, '')
  if (stripped !== w && ACTION_VERBS.has(stripped)) return true
  const stemmed = w.replace(/(ed|ing|s)$/, '')
  if (stemmed.length >= 3 && ACTION_VERBS.has(stemmed)) return true
  // Regular past tense ("Fixed", "Saved", "Migrated", "Refactored"). Length is a
  // bad test on its own — "Fixed" and "Saved" are as short as "Skilled" — so the
  // blocklist above carries the exclusion and the stem only has to be readable.
  if (w.endsWith('ed') && w.length >= 4) {
    const stem = w.slice(0, -2)
    if (stem.length >= 2 && /[aeiouy]/.test(stem) && !/[^aeiou]{4}/.test(stem)) return true
  }
  return false
}

export function startsWithActionVerb(text: string): boolean {
  const first = text.replace(/^[-•*·\s]+/, '').split(/[\s,]/)[0] ?? ''
  return isActionVerb(first)
}

function pageGeometry(resume: Resume): { ptPerPage: number; widthPt: number; heightPt: number } {
  const [w, h] = resume.theme.pageSize === 'LETTER' ? [215.9, 279.4] : [210, 297]
  return { widthPt: (w * 72) / 25.4, heightPt: (h * 72) / 25.4, ptPerPage: 0 }
}

/**
 * Page estimate that models Chrome's fragmentation: blocks are packed onto a
 * page and entries never split (the same `break-inside: avoid` the print CSS
 * uses), so an entry that does not fit starts a new page — exactly like print.
 * Labelled "≈" in the UI.
 */
export function estimatePages(resume: Resume): number {
  const theme = resume.theme
  const { widthPt, heightPt } = pageGeometry(resume)
  const usableW = widthPt - 2 * ((theme.marginX * 72) / 25.4)
  const usableH = heightPt - 2 * ((theme.marginY * 72) / 25.4)
  const serif = ['serif', 'georgia', 'garamond', 'times', 'cambria'].includes(theme.font)
  const avgCharW = theme.fontSize * (serif ? 0.465 : 0.485)
  const charsPerLine = Math.max(30, Math.floor(usableW / avgCharW))
  const lineH = theme.fontSize * theme.lineHeight
  const linesPerPage = Math.max(16, usableH / lineH)

  const linesFor = (text: string, widthFactor = 1): number => {
    const len = text.trim().length
    if (!len) return 0
    return Math.max(1, Math.ceil(len / (charsPerLine * widthFactor)))
  }

  let used = 0
  let pages = 1
  /** Place n lines; keepTogether entries jump to the next page instead of splitting. */
  const place = (n: number, keepTogether = false) => {
    if (n <= 0) return
    if (keepTogether && used > 0 && used + n > linesPerPage) {
      pages++
      used = 0
    }
    used += n
    // A block taller than a page still has to flow; count the overflow.
    while (used > linesPerPage + 0.001) {
      pages++
      used -= linesPerPage
    }
  }

  // Header block
  const p = resume.profile
  let headerLines = 0
  if (p.fullName.trim()) headerLines += (theme.nameSize / theme.fontSize) * 0.95
  if (theme.showHeadline && p.headline.trim()) headerLines += 1.15
  const contact = [p.email, p.phone, p.location, p.website, p.linkedin, p.github].filter((v) => v.trim()).join('  ·  ')
  headerLines += linesFor(contact) + 0.2
  if (p.extras.length) headerLines += 1
  place(headerLines)

  const gapLines = theme.sectionGap / lineH
  const entryGap = theme.entryGap / lineH

  for (const section of visibleSections(resume)) {
    let sectionLines = gapLines + 1.55 // heading + rule + its spacing
    let first = true

    if (section.kind === 'summary') {
      sectionLines += linesFor((section.entries[0]?.bullets ?? []).join(' '))
      place(sectionLines)
      continue
    }

    if (section.kind === 'skills' || section.kind === 'languages') {
      for (const entry of section.entries) {
        const tags = entry.tags.filter((t) => t.trim())
        if (!tags.length) continue
        sectionLines += linesFor(`${entry.title}: ${tags.join(' · ')}`)
      }
      place(sectionLines)
      continue
    }

    for (const entry of section.entries) {
      let block = 0
      if (entry.title.trim()) block += 1
      if (entry.organization.trim() || entry.location.trim()) block += 1
      if (entry.meta.trim()) block += linesFor(entry.meta)
      for (const bullet of entry.bullets) {
        if (!bullet.trim()) continue
        block += linesFor(`• ${bullet}`, 0.94)
      }
      block += entryGap
      if (first) {
        // Heading must not be orphaned: keep heading + first entry together.
        place(sectionLines + block, true)
        first = false
      } else {
        place(block, true)
      }
    }
    if (first) place(sectionLines)
  }

  return Math.max(1, Math.round(pages * 10) / 10)
}


function yearsOfExperience(resume: Resume): number {
  const exp = resume.sections.find((s) => s.kind === 'experience' && s.visible)
  if (!exp) return 0
  const parse = (v: string, end: boolean): number | null => {
    const iso = /^(\d{4})-(\d{2})$/.exec(v.trim())
    if (iso) return Number(iso[1]) + Number(iso[2]) / 12
    const yr = /^(\d{4})$/.exec(v.trim())
    if (yr) return Number(yr[1]) + (end ? 11 : 0) / 12
    return null
  }
  let min = Infinity
  let max = -Infinity
  for (const e of exp.entries) {
    const s = parse(e.startDate, false)
    const en = e.current ? new Date().getFullYear() + new Date().getMonth() / 12 : parse(e.endDate, true)
    if (s != null) min = Math.min(min, s)
    if (en != null) max = Math.max(max, en)
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return 0
  return Math.round(max - min)
}

/* ------------------------------------------------------------------ */
/*  Main analysis                                                      */
/* ------------------------------------------------------------------ */

const WEIGHTS = {
  structure: 18,
  contact: 10,
  content: 30,
  keywords: 26,
  format: 8,
  polish: 8,
}

export function analyseResume(resume: Resume): AtsResult {
  const issues: AtsIssue[] = []
  const text = resumePlainText(resume)
  const bullets = allBullets(resume)
  const words = wordCount(text)
  const pages = estimatePages(resume)
  const summary = summaryText(resume)
  const p = resume.profile
  const skillTags = resume.sections
    .filter((s) => s.kind === 'skills' && s.visible)
    .flatMap((s) => s.entries.flatMap((e) => e.tags))
    .map((t) => t.trim())
    .filter(Boolean)
  const sections = visibleSections(resume)
  const expSection = resume.sections.find((s) => s.kind === 'experience' && s.visible)
  const roles = expSection?.entries.filter((e) => e.title.trim() || e.organization.trim()) ?? []

  const add = (issue: AtsIssue) => issues.push(issue)

  /**
   * Malaysian mode. Malaysia has no national ATS spec, so this changes *what
   * counts* (phone format, state, recognised qualification, BM + English)
   * rather than adding points — the total stays 100 either way.
   */
  const region: Region = resume.region ?? detectRegion(text)

  /* ---------------- Structure ---------------- */
  let structure = 0
  if (sections.length === 0) {
    add({ id: 'no-sections', severity: 'critical', category: 'Structure', title: 'The resume has no visible sections', detail: 'An ATS needs labelled sections to file your content. Add Experience, Education and Skills.', weight: 10 })
  }
  if (resume.sections.some((s) => s.kind === 'experience' && !s.visible)) {
    add({ id: 'exp-hidden', severity: 'critical', category: 'Structure', title: 'Experience section is hidden', detail: 'This is the section recruiters scan first. Re-enable it in Content → Sections.', weight: 9 })
  }
  if (summary.length >= 60) structure += 3
  else if (summary.length > 0) {
    structure += 1
    add({ id: 'short-summary', severity: 'tip', category: 'Structure', title: 'Summary is very short', detail: 'Aim for 2–4 sentences (roughly 300–550 characters) that state your level, domain and strongest proof point.', weight: 2 })
  } else {
    const heading = resume.sections.some((s) => s.kind === 'summary' && s.visible)
    add({
      id: 'no-summary',
      severity: 'warning',
      category: 'Structure',
      title: heading ? 'Summary section is empty' : 'No professional summary',
      detail: heading
        ? 'The heading is there but there is no text under it. Three lines that mirror the target role title is enough — the writer in Content can draft it from your skills.'
        : 'Most recruiters read the top third first. Add a 3-line summary that mirrors the target role title.',
      weight: 3,
    })
  }

  if (roles.length >= 1) structure += 4
  else {
    const heading = resume.sections.some((s) => s.kind === 'experience' && s.visible)
    add({
      id: 'no-roles',
      severity: 'critical',
      category: 'Structure',
      title: heading ? 'Experience section has no roles' : 'No work experience section',
      detail: heading
        ? 'The heading is there but no roles are listed. Add a title, company and dates for each job.'
        : 'Add at least one role with a title, company and dates.',
      weight: 6,
    })
  }

  if (roles.length >= 2 && roles.filter((r) => r.bullets.some((b) => b.trim())).length >= 2) structure += 2
  else if (roles.length === 1) {
    structure += 1
    add({ id: 'single-role', severity: 'tip', category: 'Structure', title: 'Only one role listed', detail: 'If you have earlier relevant work, internships or freelance projects, list them — two or more roles read as a track record.', weight: 1 })
  } else if (roles.length >= 2) {
    structure += 1
    add({ id: 'role-bullets', severity: 'tip', category: 'Structure', title: 'A listed role has no achievement bullets', detail: 'Each role needs at least one bullet — a title and company with nothing under it reads as a gap, and keyword matching skips it.', weight: 1 })
  }

  const edu = resume.sections.find((s) => s.kind === 'education' && s.visible)
  const eduEntries = edu?.entries.filter((e) => e.title.trim() || e.organization.trim()) ?? []
  const eduText = eduEntries.map((e) => [e.title, e.organization, e.meta, ...e.bullets].join(' ')).join(' ')
  const qualification = findQualification(eduText)
  if (eduEntries.length && (region !== 'MY' || qualification)) structure += 3
  else if (eduEntries.length) {
    // Malaysian mode: a qualification the local market cannot place earns half.
    structure += 1.5
    add({
      id: 'edu-qualification',
      severity: 'warning',
      category: 'Structure',
      title: 'Education entry does not name a Malaysian qualification',
      detail: `Malaysian filters look for SPM, STPM, Diploma, Bachelor (Hons), Master or PhD. Write the qualification as it appears on the certificate — "${eduEntries[0].title.slice(0, 60) || 'your course'}…" is not one of them.`,
      weight: 1.5,
      jump: { sectionId: edu?.id, entryId: eduEntries[0].id },
    })
  } else add({ id: 'no-education', severity: 'warning', category: 'Structure', title: 'Education section missing or empty', detail: 'Even for senior candidates, ATS filters look for a degree field. One line is enough.', weight: 3 })

  if (skillTags.length >= 8) structure += 3
  else if (skillTags.length > 0) {
    structure += 1.5
    add({ id: 'few-skills', severity: 'warning', category: 'Structure', title: 'Thin skills section', detail: `Only ${skillTags.length} skills listed. ATS keyword filters read this section directly — aim for 10–18 grouped skills.`, weight: 2 })
  } else {
    const heading = resume.sections.some((s) => s.kind === 'skills' && s.visible)
    add({
      id: 'no-skills',
      severity: 'critical',
      category: 'Structure',
      title: heading ? 'Skills section is empty' : 'No skills section',
      detail: heading
        ? 'The heading is there but no skills are listed under it. Add 10–18 grouped hard skills — keyword filters read this section directly.'
        : 'Keyword matching usually starts here. Add grouped hard skills (languages, tools, platforms).',
      weight: 3,
    })
  }

  const order = sections.map((s) => s.kind)
  const expIdx = order.indexOf('experience')
  const eduIdx = order.indexOf('education')
  if (expIdx >= 0 && eduIdx >= 0 && eduIdx < expIdx) {
    add({ id: 'order', severity: 'tip', category: 'Structure', title: 'Education sits above Experience', detail: 'For candidates with 2+ years of work history, lead with Experience. Students and recent graduates can keep Education first.', weight: 1 })
  } else structure += 1

  const unrecognised = sections.filter((s) => !isStandardTitle(s.kind, s.title) && s.kind !== 'custom')
  const headingPts = region === 'MY' ? 1 : 2
  if (unrecognised.length === 0) structure += headingPts
  else if (unrecognised.length < 2) structure += headingPts / 2
  if (unrecognised.length) {
    add({
      id: 'headings',
      severity: unrecognised.length > 1 ? 'warning' : 'tip',
      category: 'Structure',
      title: `Non-standard heading${unrecognised.length > 1 ? 's' : ''}: ${unrecognised.map((s) => `"${s.title}"`).join(', ')}`,
      detail: 'ATS section detection is literal. "Where I\'ve Worked" may be filed as a custom block. Use "Professional Experience" or "Work Experience".',
      weight: headingPts,
    })
  }

  if (region === 'MY') {
    /**
     * Malaysian employers expect Bahasa Malaysia and English to be listed.
     * The point comes out of the heading allowance, so the total stays 18.
     */
    const langSection = resume.sections.find((s) => s.kind === 'languages' && s.visible)
    const langText = langSection ? langSection.entries.flatMap((e) => [...e.tags, ...e.bullets, e.title]).join(', ') : ''
    const lang = checkLanguages(langText)
    if (lang.hasMalay && lang.hasEnglish) structure += 1
    else {
      add({
        id: 'languages',
        severity: 'warning',
        category: 'Structure',
        title: langSection ? (lang.hasMalay ? 'English is not listed under Languages' : 'Bahasa Malaysia is not listed under Languages') : 'No Languages section',
        detail: 'Malaysian shortlists usually check for Bahasa Malaysia and English. Add a Languages section and give a level for each — "Bahasa Malaysia (native), English (professional)".',
        weight: 1,
        jump: langSection ? { sectionId: langSection.id } : undefined,
      })
    }
  }

  /* ---------------- Contact ---------------- */
  let contact = 0
  if (p.fullName.trim().split(/\s+/).length >= 2) contact += 2
  else add({ id: 'name', severity: 'critical', category: 'Contact', title: 'Full name missing or incomplete', detail: 'Use the name you apply with — first and last name on the first line.', weight: 2 })

  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(p.email.trim())) contact += 3
  else add({ id: 'email', severity: 'critical', category: 'Contact', title: 'Email address is missing or malformed', detail: 'Parsers reject resumes without a valid email. Use firstname.lastname@domain.com.', weight: 3 })

  const phoneCheck = checkMalaysianPhone(p.phone)
  const digits = p.phone.replace(/\D/g, '')
  const phoneOk = region === 'MY' ? phoneCheck.ok : digits.length >= 8
  if (phoneOk) contact += 2
  else add({
    id: 'phone',
    severity: region === 'MY' ? 'critical' : 'warning',
    category: 'Contact',
    title: region === 'MY' ? 'Phone number is not in a Malaysian format' : 'Phone number missing or too short',
    detail: region === 'MY'
      ? `${phoneCheck.why} Malaysian recruiters call local numbers, and an unparseable one is skipped entirely.`
      : 'Include country code, e.g. +60 12 345 6789.',
    weight: 2,
  })

  const locCheck = checkMalaysianLocation(p.location)
  const locationOk = region === 'MY' ? locCheck.ok : p.location.trim().length > 2
  if (locationOk) contact += 2
  else add({
    id: 'location',
    severity: 'warning',
    category: 'Contact',
    title: region === 'MY' ? 'Location is not a Malaysian state or city' : 'Location missing',
    detail: region === 'MY'
      ? 'Write city and state the way JobStreet lists them — "Petaling Jaya, Selangor" or "Kuala Lumpur" — so state and region filters can place you.'
      : 'City and country is enough — many ATS filters screen by region.',
    weight: 2,
  })
  if (region === 'MY' && locationOk && !locCheck.state) {
    add({ id: 'location-state', severity: 'tip', category: 'Contact', title: 'Location has no Malaysian state', detail: 'Add the state or federal territory: employers filter by state, and "Malaysia" alone leaves that filter blank.', weight: 0 })
  }

  const links = [p.linkedin, p.github, p.website].filter((v) => v.trim())
  if (links.length > 0) contact += 1
  else add({ id: 'links', severity: 'tip', category: 'Contact', title: 'No profile links', detail: 'Add LinkedIn or a portfolio. Display them as plain text without "https://" so parsers keep them intact.', weight: 1 })

  /* ---------------- Content quality ---------------- */
  let content = 0
  const bulletCount = bullets.length
  if (bulletCount >= 8) content += 5
  else if (bulletCount >= 5) content += 3
  else if (bulletCount > 0) content += 1
  if (bulletCount < 5) {
    add({ id: 'few-bullets', severity: 'warning', category: 'Content', title: 'Too few achievement bullets', detail: `Only ${bulletCount} bullet${bulletCount === 1 ? '' : 's'} across the whole resume. Aim for 3–5 per recent role.`, weight: 2 })
  }

  // A number only counts when it measures something — see isQuantified.
  const quantified = bullets.filter((b) => isQuantified(b.text))
  const qRatio = bulletCount ? quantified.length / bulletCount : 0
  if (qRatio >= 0.5) content += 7
  else if (qRatio >= 0.3) content += 4.5
  else if (qRatio > 0) content += 2
  if (qRatio < 0.3 && bulletCount >= 3) {
    add({
      id: 'quantify',
      severity: 'critical',
      category: 'Content',
      title: `Only ${Math.round(qRatio * 100)}% of bullets carry a real measurement`,
      detail: 'Scale (users, revenue, uptime), delta (%) or time saved. Version numbers and years do not count — "moved to React 18" is not a result, "cut first paint by 38%" is.',
      weight: 5.5,
    })
  } else if (qRatio < 0.5 && bulletCount >= 3) {
    add({
      id: 'quantify-more',
      severity: 'tip',
      category: 'Content',
      title: `${Math.round(qRatio * 100)}% of bullets carry a measurement`,
      detail: 'Half is the threshold for full marks. The remaining bullets can often take a scale or a delta without inventing anything.',
      weight: 2.5,
    })
  }

  const actionBullets = bullets.filter((b) => startsWithActionVerb(b.text))
  const aRatio = bulletCount ? actionBullets.length / bulletCount : 0
  if (aRatio >= 0.7) content += 6
  else if (aRatio >= 0.4) content += 3.5
  else if (aRatio > 0) content += 1.5
  if (aRatio < 0.4 && bulletCount >= 3) {
    const sample = bullets.filter((b) => !startsWithActionVerb(b.text))[0]
    add({
      id: 'verbs',
      severity: 'warning',
      category: 'Content',
      title: `${Math.round((1 - aRatio) * 100)}% of bullets don't open with an action verb`,
      detail: sample ? `Example: "${sample.text.slice(0, 70)}…" — start with a strong verb (Led, Built, Reduced, Automated).` : 'Start every bullet with a past-tense action verb.',
      weight: 4.5,
    })
  }

  const weak = bullets.filter((b) => WEAK_OPENERS.some((w) => b.text.toLowerCase().includes(w)))
  if (weak.length === 0) content += 3.5
  else {
    add({
      id: 'weak-openers',
      severity: 'warning',
      category: 'Content',
      title: `${weak.length} bullet${weak.length > 1 ? 's' : ''} use passive or duty-style phrasing`,
      detail: `Phrases like "responsible for" describe a job description, not an achievement. Rewrite as outcome + action: "${weak[0].text.slice(0, 60)}…".`,
      weight: 3.5,
    })
  }

  const pronouns = bullets.filter((b) => PRONOUN_RE.test(b.text))
  if (pronouns.length === 0) content += 3
  else {
    add({ id: 'pronouns', severity: 'warning', category: 'Content', title: 'First-person pronouns in bullets', detail: 'Drop "I", "my" and "we" — resumes are written in implied first person ("Led a team of 6").', weight: 3 })
  }

  const avgLen = bulletCount ? bullets.reduce((n, b) => n + b.text.length, 0) / bulletCount : 0
  if (avgLen >= 70 && avgLen <= 220) content += 4.5
  else if (bulletCount >= 3) {
    content += 2
    add({
      id: 'bullet-length',
      severity: 'tip',
      category: 'Content',
      title: avgLen > 220 ? 'Bullets are long' : 'Bullets are very short',
      detail: avgLen > 220
        ? `Average ${Math.round(avgLen)} characters. Keep each bullet to one idea and under ~200 characters so it scans fast.`
        : `Average ${Math.round(avgLen)} characters. One-line bullets read as a task list; add the outcome or scale.`,
      weight: 2.5,
    })
  }

  const overLong = bullets.filter((b) => b.text.length > 300)
  if (overLong.length) {
    add({ id: 'long-bullet', severity: 'tip', category: 'Content', title: `${overLong.length} bullet${overLong.length > 1 ? 's are' : ' is'} over 300 characters`, detail: 'Split them into two bullets — one for the action, one for the measured result.', weight: 1 })
  }

  const dupes = findDuplicateBullets(bullets.map((b) => b.text))
  if (dupes.length) {
    add({ id: 'dupes', severity: 'warning', category: 'Content', title: `${dupes.length} repeated bullet${dupes.length > 1 ? 's' : ''}`, detail: `Identical text appears more than once ("${dupes[0].slice(0, 50)}…"). Duplicates look auto-generated and waste space.`, weight: 1 })
  } else content += 1

  if (summary.length > 900) {
    add({ id: 'long-summary', severity: 'tip', category: 'Content', title: 'Summary is too long for the top of the page', detail: `${summary.length} characters. Trim to 3–4 lines; push detail into bullets.`, weight: 1 })
  }

  /* ---------------- Keywords / tailoring ---------------- */
  const jd = resume.target.jobDescription.trim()
  const kw = analyseKeywords(jd, text)
  let keywords = 0
  const keywordMax = jd ? WEIGHTS.keywords : 0
  if (jd) {
    keywords = Math.min(WEIGHTS.keywords, kw.coverage * WEIGHTS.keywords * 1.15)
    if (kw.coverage < 0.55) {
      add({
        id: 'kw-coverage',
        severity: kw.coverage < 0.3 ? 'critical' : 'warning',
        category: 'Keywords',
        title: `Only ${Math.round(kw.coverage * 100)}% of the job's key terms appear in your resume`,
        detail: `Missing: ${kw.missing.slice(0, 6).map((m) => m.term).join(', ')}. Add the ones you genuinely have — in Skills and in at least one bullet.`,
        weight: 16,
      })
    }
    if (resume.target.role.trim()) {
      const roleWords = resume.target.role.toLowerCase().split(/\s+/).filter((w) => w.length > 3)
      const head = `${resume.profile.headline} ${summary}`.toLowerCase()
      const missingRole = roleWords.filter((w) => !head.includes(w))
      if (missingRole.length > 1) {
        add({
          id: 'role-title',
          severity: 'tip',
          category: 'Keywords',
          title: 'Target job title not mirrored in your headline',
          detail: `The posting is for "${resume.target.role}". Recruiters search by title — consider using that exact phrase in your headline or summary.`,
          weight: 0,
        })
      }
    }
  }

  /* ---------------- Format ---------------- */
  let format = 0
  const theme = resume.theme
  if (theme.fontSize >= 9.5 && theme.fontSize <= 12.5) format += 2
  else add({ id: 'font-size', severity: 'warning', category: 'Format', title: 'Body text size is outside the readable ATS range', detail: 'Keep body text between 9.5pt and 12pt. Smaller risks truncation when parsed to plain text.', weight: 2 })

  if (theme.marginX >= 10 && theme.marginX <= 25 && theme.marginY >= 8) format += 2
  else add({ id: 'margins', severity: 'tip', category: 'Format', title: 'Margins are unusually tight', detail: 'Keep at least 10mm side margins; some printers and parsers clip the edges.', weight: 2 })

  if (isAtsFont(theme.font)) format += 2
  else add({ id: 'font', severity: 'tip', category: 'Format', title: 'Decorative font detected', detail: 'Stick to Arial, Calibri, Cambria, Georgia, Garamond or Times — script and display fonts can garble extraction.', weight: 2 })

  if (pages <= 2.2) format += 2
  else add({ id: 'length', severity: 'warning', category: 'Format', title: `Resume estimates ${pages} pages`, detail: 'Two pages is the ceiling for almost every role. Cut older roles to one line each or drop bullets from jobs older than 10 years.', weight: 2 })

  // Page size is not scored: A4 and Letter both parse correctly, and handing a
  // point to everyone who has one was a free point, not a check.
  if (theme.paperTint.toLowerCase() !== '#ffffff') {
    add({ id: 'tint', severity: 'tip', category: 'Format', title: 'Non-white page background', detail: 'Tinted paper looks distinctive on screen but can print muddy and some parsers drop it. Keep white for applications.', weight: 0 })
  }

  /* ---------------- Polish ---------------- */
  let polish = 0
  const lower = text.toLowerCase()
  const foundTypos = Object.keys(TYPOS).filter((t) => new RegExp(`\\b${t}\\b`).test(lower))
  if (foundTypos.length === 0) polish += 3
  else {
    add({
      id: 'typos',
      severity: 'warning',
      category: 'Polish',
      title: `${foundTypos.length} likely spelling error${foundTypos.length > 1 ? 's' : ''}`,
      detail: foundTypos.slice(0, 6).map((t) => `"${t}" → "${TYPOS[t]}"`).join(' · '),
      weight: 3,
    })
  }

  const foundBuzz = BUZZWORDS.filter((b) => lower.includes(b))
  if (foundBuzz.length === 0) polish += 2
  else {
    add({ id: 'buzz', severity: 'tip', category: 'Polish', title: 'Cliché phrases detected', detail: `${foundBuzz.slice(0, 5).map((b) => `"${b}"`).join(', ')}. Replace with evidence — "detail-oriented" is worth nothing without a number.`, weight: 2 })
  }

  const missingDates = roles.filter((r) => !r.startDate.trim() || (!r.current && !r.endDate.trim()))
  if (missingDates.length === 0 && roles.length) polish += 2
  else if (missingDates.length) {
    add({ id: 'dates', severity: 'warning', category: 'Polish', title: `${missingDates.length} role${missingDates.length > 1 ? 's' : ''} missing a start or end date`, detail: 'Date ranges drive the ATS "years of experience" calculation. Add MM/YYYY for each role, or tick "Current".', weight: 2 })
  }

  const verbStarts = bullets.map((b) => b.text.split(/\s+/)[0]?.toLowerCase())
  const repeated = verbStarts.filter((v, i) => v && verbStarts.indexOf(v) !== i)
  if (repeated.length === 0) polish += 1
  else {
    if (repeated.length <= 2) polish += 0.5
    add({ id: 'repeated-verbs', severity: 'tip', category: 'Polish', title: 'Repeated opening verbs', detail: `"${repeated[0]}" opens ${repeated.filter((v) => v === repeated[0]).length + 1} bullets. Vary your verbs — Led, Built, Cut, Automated, Owned.`, weight: 0.5 })
  }

  const softOnly = skillTags.length > 0 && skillTags.every((s) => SOFT_SKILLS.has(s.toLowerCase()))
  if (softOnly) {
    add({ id: 'soft-skills', severity: 'warning', category: 'Content', title: 'Skills section contains only soft skills', detail: 'ATS keyword matching looks for tools, languages and platforms. Add hard skills and demonstrate soft skills through bullets.', weight: 0 })
  }

  const emailDomain = p.email.split('@')[1]?.toLowerCase() ?? ''
  if (/aol\.|hotmail\.|yahoo\./.test(emailDomain)) {
    add({ id: 'email-provider', severity: 'tip', category: 'Contact', title: 'Consumer email provider', detail: 'Not a blocker, but a Gmail/Outlook address or a personal domain reads more current than an old hotmail/yahoo address.', weight: 0.5 })
  }

  /* ---------------- Malaysian market conventions ---------------- */
  if (region === 'MY') {
    /**
     * Advice-only checks. They do not move the score: Malaysia has no national
     * ATS spec to score against, and a Malaysian who follows every one of these
     * should not rank above one who does not — but each is a real screening
     * habit on JobStreet/MYFutureJobs, so the candidate should see it.
     */
    const early = /intern|junior|fresh|entry|graduate/i.test(resume.target.level)

    if (CGPA_RE.test(eduText)) {
      // fine
    } else if (qualification && qualification.rank >= 4 && early) {
      add({
        id: 'cgpa',
        severity: 'tip',
        category: 'Structure',
        title: 'No CGPA in the education entry',
        detail: 'For a first job, Malaysian employers expect the CGPA to two decimals next to the qualification — "Bachelor of Computer Science (Hons), CGPA 3.52/4.00". Leave it out after a few years of work.',
        weight: 0,
        jump: { sectionId: edu?.id, entryId: eduEntries[0]?.id },
      })
    }

    if (IC_RE.test(text)) {
      add({
        id: 'ic-number',
        severity: 'warning',
        category: 'Contact',
        title: 'Identity card number on the resume',
        detail: 'Your MyKad number is personal data under PDPA 2010 (Act 709) and is not needed to apply. Give it on the employer\'s form after shortlisting, not on a document you email around.',
        weight: 0,
      })
    }

    const privateHits = PRIVATE_FIELDS.filter((f) => f.re.test(text)).map((f) => f.label)
    if (privateHits.length) {
      add({
        id: 'private-fields',
        severity: 'tip',
        category: 'Contact',
        title: `Personal details that PDPA advises against: ${privateHits.join(', ')}`,
        detail: 'Date of birth, marital status, religion and race are not selection criteria under Malaysian practice and are personal data under PDPA 2010. Remove them unless a specific application asks.',
        weight: 0,
      })
    }

    const usSpellings = US_SPELLINGS
      .filter(([re]) => new RegExp(re.source, 'i').test(text))
      .map(([re, fixed]) => `"${(text.match(new RegExp(re.source, 'i')) ?? [''])[0]}" → "${fixed}"`)
    if (usSpellings.length) {
      add({
        id: 'my-spelling',
        severity: 'tip',
        category: 'Polish',
        title: 'American spelling in a Malaysian application',
        detail: `Malaysian English follows British spelling — ${usSpellings.slice(0, 5).join(', ')}. Consistency matters more than the choice, but mixed spelling inside one document reads as copied text.`,
        weight: 0,
      })
    }

    const jdText = resume.target.jobDescription
    const asksStatus = /\b(citizen|citizenship|work\s+(pass|permit|authorisation|authorization)|visa|permanent resident|\bpr\b|malaysian only)\b/i.test(jdText)
    if (asksStatus && !WORK_STATUS_RE.test(text)) {
      add({
        id: 'work-status',
        severity: 'warning',
        category: 'Contact',
        title: 'The ad asks about work authorisation, your resume does not say',
        detail: 'Malaysian postings that mention citizenship or a work pass screen for it early. Add one line — "Malaysian citizen" or "Employment Pass holder" — rather than leaving the recruiter to ask.',
        weight: 0,
      })
    }
  }

  /* ---------------- Assemble ---------------- */
  const substance = roles.length + bulletCount + skillTags.length + (summary ? 1 : 0)
  if (substance < 3) {
    structure = Math.min(structure, 0)
    content = Math.min(content, 0)
    format = Math.min(format, 1)
    polish = Math.min(polish, 1)
    add({
      id: 'empty',
      severity: 'critical',
      category: 'Structure',
      title: 'Nothing to score yet',
      detail: 'Add a role, a few achievement bullets and your skills. Formatting and spelling credit are withheld until there is content to evaluate.',
      weight: 10,
    })
  }

  const categories: AtsCategoryScore[] = [
    { id: 'structure', label: 'Structure & sections', score: clampScore(structure, WEIGHTS.structure), max: WEIGHTS.structure, note: 'Headings an ATS can file' },
    { id: 'contact', label: 'Contact details', score: clampScore(contact, WEIGHTS.contact), max: WEIGHTS.contact, note: 'What parsers can extract' },
    { id: 'content', label: 'Achievement quality', score: clampScore(content, WEIGHTS.content), max: WEIGHTS.content, note: 'Verbs, metrics, specificity' },
    {
      id: 'keywords',
      label: 'Keyword tailoring',
      score: clampScore(keywords, keywordMax),
      max: keywordMax,
      note: jd ? `${Math.round(kw.coverage * 100)}% JD term coverage` : 'Paste a job description to measure',
    },
    { id: 'format', label: 'ATS-safe formatting', score: clampScore(format, WEIGHTS.format), max: WEIGHTS.format, note: 'Fonts, margins, length' },
    { id: 'polish', label: 'Polish & consistency', score: clampScore(polish, WEIGHTS.polish), max: WEIGHTS.polish, note: 'Typos, clichés, dates' },
  ]

  const measured = categories.filter((c) => c.max > 0)
  const measuredMax = measured.reduce((n, c) => n + c.max, 0)
  const measuredScore = measured.reduce((n, c) => n + c.score, 0)
  const raw = measuredMax > 0 ? Math.round((measuredScore / measuredMax) * 100) : 0
  const score = substance < 3 ? Math.min(raw, 12) : raw

  const severityRank = { critical: 0, warning: 1, tip: 2 }
  issues.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || b.weight - a.weight)

  return {
    score,
    region,
    measuredMax,
    grade: gradeFor(score),
    summaryLine: summaryLineFor(score, issues),
    categories,
    issues,
    stats: {
      words,
      bullets: bulletCount,
      quantifiedBullets: quantified.length,
      actionBullets: actionBullets.length,
      pages,
      avgBulletChars: Math.round(avgLen),
      roles: roles.length,
      skills: skillTags.length,
      yearsExperience: yearsOfExperience(resume),
    },
    keywords: {
      available: Boolean(jd),
      required: kw.hits.sort((a, b) => Number(a.matched) - Number(b.matched) || b.count - a.count),
      coverage: kw.coverage,
      missing: kw.missing,
    },
  }
}

/* ------------------------------------------------------------------ */

function clampScore(value: number, max: number): number {
  return Math.max(0, Math.min(max, Math.round(value * 10) / 10))
}

function gradeFor(score: number): string {
  if (score >= 90) return 'Excellent'
  if (score >= 80) return 'Strong'
  if (score >= 70) return 'Fair'
  if (score >= 55) return 'Needs work'
  return 'At risk'
}

function summaryLineFor(score: number, issues: AtsIssue[]): string {
  const critical = issues.filter((i) => i.severity === 'critical').length
  if (critical > 0) return `${critical} issue${critical > 1 ? 's' : ''} could get this resume filtered out before a human reads it.`
  if (score >= 85) return 'Recruiter-ready. Fixes left are polish, not blockers.'
  return 'Structurally sound — tighten the flagged items to raise your odds.'
}

function findDuplicateBullets(list: string[]): string[] {
  const seen = new Map<string, number>()
  const dupes: string[] = []
  for (const raw of list) {
    const key = raw.toLowerCase().replace(/\s+/g, ' ').trim()
    seen.set(key, (seen.get(key) ?? 0) + 1)
    if (seen.get(key) === 2) dupes.push(raw)
  }
  return dupes
}

function isStandardTitle(kind: string, title: string): boolean {
  const map: Record<string, string[]> = {
    summary: ['summary', 'professional summary', 'profile', 'about', 'objective', 'career summary'],
    experience: ['experience', 'work experience', 'professional experience', 'employment history', 'work history'],
    education: ['education', 'academic background', 'qualifications'],
    skills: ['skills', 'technical skills', 'core competencies', 'expertise'],
    projects: ['projects', 'selected projects', 'portfolio'],
    certifications: ['certifications', 'certificates', 'licenses'],
    awards: ['awards', 'honours', 'honors', 'achievements', 'awards honours', 'awards and honours', 'honours awards'],
    publications: ['publications', 'research'],
    languages: ['languages'],
  }
  // Compare with punctuation stripped on both sides so "Awards & Honours"
  // matches the "awards honours" canonical form.
  const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
  const key = norm(title)
  return (map[kind] ?? []).some((entry) => norm(entry) === key)
}

function isAtsFont(font: string): boolean {
  return ['sans', 'arial', 'calibri', 'segoe', 'verdana', 'tahoma', 'trebuchet', 'serif', 'georgia', 'garamond', 'times', 'cambria'].includes(font)
}

export { formatDate }

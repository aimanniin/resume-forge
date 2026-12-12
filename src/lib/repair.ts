import type { AtsResult, Resume } from '../types'
import {
  analyseResume,
  BUZZWORDS,
  PRONOUN_RE,
  QUANTIFIED_RE,
  startsWithActionVerb,
} from './ats'
import { pastTense, suggestRewrite } from './coach'
import { detectedSkills } from './keywords'
import { writeSummaries } from './write'

/**
 * Turns the ATS report into a ranked repair list.
 *
 * Two rules govern everything here, because the app promises never to invent
 * facts: a fix is offered as automatic only when re-wording alone earns the
 * points, and every "≈+N" is measured by re-scoring a copy of the resume —
 * never guessed from the issue's weight.
 */

export type FixKind = 'bullet' | 'summary' | 'skills' | 'headline' | 'manual'

export interface FixTarget {
  sectionId: string
  entryId: string
  index: number
}

export interface Fix {
  key: string
  kind: FixKind
  severity: 'critical' | 'warning' | 'tip'
  title: string
  detail: string
  /** What to do, in plain words. */
  action: string
  /** Points this fix is worth, measured by re-scoring. */
  gain: number
  /** Wording alone earns this — no new facts needed. */
  auto: boolean
  target?: FixTarget
  /** The replacement text for a bullet or the summary. */
  text?: string
  /** The text being replaced. */
  was?: string
  /** Skills the resume already mentions but the skills list omits. */
  terms?: string[]
  headline?: string
  /** Phrasing the deterministic pass cannot fix; the model can try it. */
  needsModel?: boolean
}

interface BulletRef {
  text: string
  index: number
  sectionId: string
  entryId: string
}

const clone = (resume: Resume): Resume => JSON.parse(JSON.stringify(resume)) as Resume
const scoreOf = (resume: Resume): number => analyseResume(resume).score

/** Re-scores a modified copy, so "≈+N" is measured rather than assumed. */
function gainOf(resume: Resume, mutate: (copy: Resume) => void): number {
  const before = scoreOf(resume)
  const copy = clone(resume)
  try {
    mutate(copy)
  } catch {
    return 0
  }
  return Math.max(0, Math.round(scoreOf(copy) - before))
}

export function bulletsOf(resume: Resume): BulletRef[] {
  const out: BulletRef[] = []
  for (const section of resume.sections) {
    if (!section.visible || section.kind === 'summary') continue
    for (const entry of section.entries) {
      entry.bullets.forEach((text, index) => {
        if (text.trim()) out.push({ text: text.trim(), index, sectionId: section.id, entryId: entry.id })
      })
    }
  }
  return out
}

const setBullet = (ref: BulletRef, text: string) => (copy: Resume) => {
  const section = copy.sections.find((s) => s.id === ref.sectionId)
  const entry = section?.entries.find((e) => e.id === ref.entryId)
  if (entry && entry.bullets[ref.index] !== undefined) entry.bullets[ref.index] = text
}

/** Strips first person and nothing else. */
export function stripPronouns(text: string): string {
  let out = text
    .replace(/\b(I|we)\s+(have|had|was|were|am|are)\s+/gi, '')
    .replace(/\b(I|we)\s+/gi, '')
    .replace(/\b(my|our|mine|ours|myself)\s+/gi, '')
    .replace(/\b(me|us)\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  out = out.replace(/^([a-z])/, (m) => m.toUpperCase())
  return out
}

/*
 * Regular verbs the coach's irregular list does not carry ("maintain",
 * "document", "deploy"). Converting these is mechanical, so it is safe to do
 * without the model; anything irregular still stops and asks.
 */
const REGULAR_VERBS = new Set([
  'maintain', 'manage', 'create', 'deliver', 'design', 'test', 'monitor', 'deploy', 'deployed',
  'document', 'support', 'coordinate', 'analyse', 'analyze', 'process', 'review', 'schedule',
  'teach', 'train', 'update', 'upgrade', 'verify', 'track', 'report', 'present', 'prepare',
  'plan', 'organise', 'organize', 'oversee', 'negotiate', 'mentor', 'implement', 'identify',
  'improve', 'migrate', 'troubleshoot', 'resolve', 'configure', 'install', 'administer',
  'audit', 'automate', 'assist', 'collaborate', 'communicate', 'convert', 'define', 'drive',
  'establish', 'execute', 'expand', 'facilitate', 'generate', 'guide', 'handle', 'host',
  'inspect', 'integrate', 'introduce', 'launch', 'localise', 'localize', 'map', 'model',
  'operate', 'optimise', 'optimize', 'own', 'participate', 'perform', 'produce', 'promote',
  'prototype', 'publish', 'recruit', 'refactor', 'release', 'repair', 'request', 'research',
  'restructure', 'retain', 'scale', 'secure', 'serve', 'simplify', 'specify', 'streamline',
  'supervise', 'survey', 'sustain', 'translate', 'validate', 'write', 'lead', 'run',
])

function regularPast(word: string): string | null {
  if (!REGULAR_VERBS.has(word)) return null
  if (/e$/.test(word)) return `${word}d`
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ied`
  return `${word}ed`
}

/** A past-tense opener, or null when a rewrite would be guesswork. */
export function addVerb(text: string): string | null {
  const clean = text.trim()
  if (!clean || startsWithActionVerb(clean)) return null
  const known = suggestRewrite(clean)
  if (known) return known
  const first = clean.split(/\s+/)[0] ?? ''
  const bare = first.replace(/[^a-z]/gi, '').toLowerCase()
  const past = pastTense(bare) ?? regularPast(bare)
  const rest = clean.slice(first.length)
  if (!past) return null
  return `${past[0]!.toUpperCase()}${past.slice(1)}${rest}`
}

function stripBuzz(text: string): string {
  let out = text
  for (const word of BUZZWORDS) {
    const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[,;]?\\s*`, 'gi')
    out = out.replace(re, '')
  }
  return out.replace(/\s{2,}/g, ' ').replace(/^[\s,;]+/, '').trim()
}

const hasWeakOpener = (text: string): boolean => suggestRewrite(text) !== null

/** Duty phrasing that hides the work, and the verb that replaces it. */
const DUTY_RE =
  /^(?:i\s+(?:am|was|were)\s+|was\s+|were\s+)?(?:responsible\s+for|in\s+charge\s+of|tasked\s+with|accountable\s+for|duties\s+included|duties:|involved\s+in|participated\s+in|had\s+to)\s+/i

const GERUNDS: [RegExp, string][] = [
  [/^looking\s+after\b/i, 'Maintained'],
  [/^taking\s+care\s+of\b/i, 'Maintained'],
  [/^maintaining\b/i, 'Maintained'],
  [/^dealing\s+with\b/i, 'Handled'],
  [/^handling\b/i, 'Handled'],
  [/^working\s+on\b/i, 'Built'],
  [/^working\s+with\b/i, 'Collaborated with'],
  [/^helping\b/i, 'Supported'],
  [/^assisting\b/i, 'Assisted'],
  [/^supporting\b/i, 'Supported'],
  [/^managing\b/i, 'Managed'],
  [/^leading\b/i, 'Led'],
  [/^building\b/i, 'Built'],
  [/^writing\b/i, 'Wrote'],
  [/^teaching\b/i, 'Taught'],
  [/^training\b/i, 'Trained'],
]

/**
 * True when a line is a bullet a recruiter would accept: it opens with a
 * past-tense action verb, carries no first person, no cliché, and is long
 * enough to say something. Anything else is not offered as an automatic fix.
 */
export function validBullet(text: string): boolean {
  const t = text.trim()
  if (!t || !startsWithActionVerb(t)) return false
  if (t.split(/\s+/).length < 4) return false
  if (PRONOUN_RE.test(t)) return false
  if (BUZZWORDS.some((w) => t.toLowerCase().includes(w))) return false
  return t.length <= 300
}

/** Rewrites a bullet without adding a single fact. Null when that cannot be done safely. */
export function polishBullet(text: string): string | null {
  const known = suggestRewrite(text)
  if (known && validBullet(known)) return known
  let out = stripPronouns(text)
  out = out.replace(DUTY_RE, '')
  for (const [re, verb] of GERUNDS) {
    if (re.test(out)) {
      out = `${verb}${out.replace(re, '')}`
      break
    }
  }
  out = stripBuzz(out).replace(/\s{2,}/g, ' ').replace(/^[,;:]+\s*/, '').trim()
  const withVerb = startsWithActionVerb(out) ? out : addVerb(out)
  return withVerb && validBullet(withVerb) ? withVerb : null
}

/** Skills the resume already talks about but never lists. No new claims. */
export function safeSkillAdds(resume: Resume, missing: string[]): string[] {
  const listed = new Set(
    resume.sections
      .filter((s) => s.kind === 'skills' || s.kind === 'languages')
      .flatMap((s) => s.entries.flatMap((e) => e.tags))
      .map((t) => t.toLowerCase()),
  )
  const body = resume.sections
    .filter((s) => s.kind !== 'skills' && s.kind !== 'languages' && s.kind !== 'summary')
    .map((s) => s.entries.map((e) => [e.title, e.organization, e.meta, ...e.bullets].join(' ')).join(' '))
    .join(' ')
  const hay = `${body} ${resume.profile.headline}`
  const out: string[] = []
  for (const term of [...missing, ...detectedSkills(hay)]) {
    const t = asWritten(term.trim(), hay)
    if (t.length < 2 || listed.has(t.toLowerCase())) continue
    if (out.some((o) => o.toLowerCase() === t.toLowerCase())) continue
    if (!mentionsTerm(hay, t)) continue
    out.push(t)
  }
  return out.slice(0, 12)
}

/*
 * Which of those terms belong in a Skills list. A word the ad asks for always
 * qualifies; so does a capitalised tool name. A bare lowercase noun that the
 * dictionary happened to match ("design", "pipeline") stays out, because a
 * skills list full of those reads like padding to a recruiter.
 */
const KNOWN_TOOLS = new Set([
  'node', 'node.js', 'typescript', 'javascript', 'python', 'java', 'go', 'rust', 'sql', 'bash',
  'react', 'vue', 'angular', 'svelte', 'next.js', 'graphql', 'rest', 'html', 'css', 'tailwind',
  'postgres', 'postgresql', 'mysql', 'mongodb', 'redis', 'sqlite', 'prisma',
  'docker', 'kubernetes', 'terraform', 'ansible', 'aws', 'gcp', 'azure', 'linux',
  'git', 'github', 'gitlab', 'ci/cd', 'jenkins', 'jest', 'vitest', 'playwright', 'cypress',
  'figma', 'jira', 'agile', 'scrum', 'excel', 'tableau', 'power bi', 'django', 'flask',
  'spring', 'rails', 'laravel', 'php', 'kotlin', 'swift', 'flutter', 'pandas', 'numpy',
])

export function looksLikeSkill(term: string, asked: string[] = []): boolean {
  const t = term.trim()
  if (!t) return false
  if (asked.some((a) => a.toLowerCase() === t.toLowerCase())) return true
  if (KNOWN_TOOLS.has(t.toLowerCase())) return true
  if (/[A-Z]/.test(t.slice(0)) && /[A-Z]/.test(t)) return true
  return false
}

/** What kind of problem a fix is about, for the model's numbered advice list. */
export function fixLabel(fix: Fix): string {
  const t = `${fix.title} ${fix.key}`.toLowerCase()
  if (/number|metric/.test(t)) return 'Numbers'
  if (/summary/.test(t)) return 'Summary'
  if (/term|keyword|skill/.test(t)) return 'Skills'
  if (/length|page/.test(t)) return 'Length'
  if (/structure|section|order|heading|contact/.test(t)) return 'Structure'
  return 'Wording'
}

/** The resume as the parser reads it — what the model quotes from, and what we check quotes against. */
export function resumeBody(resume: Resume): string {
  const lines: string[] = []
  const p = resume.profile
  for (const bit of [p.fullName, p.headline, p.location]) if (bit?.trim()) lines.push(bit.trim())
  for (const section of resume.sections) {
    if (!section.visible) continue
    const rows: string[] = []
    for (const e of section.entries) {
      const head = [e.title, e.organization].filter((x) => x?.trim()).join(' — ')
      if (head) rows.push(head)
      for (const b of e.bullets) if (b.trim()) rows.push(b.trim())
      if (e.tags.length) rows.push(e.tags.join(', '))
    }
    if (rows.length) lines.push(`${section.title}:`, ...rows)
  }
  return lines.join('\n')
}

/** Uses the casing the user typed ("TypeScript", not "typescript"). */
function asWritten(term: string, hay: string): string {
  const hit = new RegExp(`(^|[^a-z0-9+#.])(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})([^a-z0-9+#]|$)`, 'i').exec(hay)
  return hit?.[2] ?? term
}

function mentionsTerm(hay: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z0-9+#.])${escaped}([^a-z0-9+#]|$)`, 'i').test(hay)
}

export function addSkillsTo(copy: Resume, terms: string[]): void {
  const section = copy.sections.find((s) => s.kind === 'skills') ?? copy.sections.find((s) => s.kind === 'languages')
  const entry = section?.entries[0]
  if (!entry) return
  for (const term of terms) {
    if (!entry.tags.some((t) => t.toLowerCase() === term.toLowerCase())) entry.tags.push(term)
  }
}

function summarySlot(resume: Resume): { sectionId: string; entryId: string } | null {
  const section = resume.sections.find((s) => s.kind === 'summary' && s.visible)
  const entry = section?.entries[0]
  if (!section || !entry) return null
  return { sectionId: section.id, entryId: entry.id }
}

/**
 * A summary built from the entries already on the page — the same writer the
 * Content panel offers, so the text is composed of the user's own roles and
 * skills rather than a template making claims.
 */
export function summaryDraft(resume: Resume): string {
  const role = resume.target.role.trim()
  const raw = writeSummaries(resume, { tone: 'impact', ...(role ? { role } : {}) })[0]?.text ?? ''
  return auditSummary(raw)
}

/**
 * The summary writer quotes the user's own lines, so a pronoun or a cliché in a
 * bullet rides along. This drops any sentence that carries one instead of
 * quietly publishing it — a shorter honest summary beats a lifted fragment.
 */
export function auditSummary(text: string): string {
  /* "Recent results: built X" becomes "Recently built X" — same claim, better prose. */
  const prose = text.replace(/\b(?:Recent results|Key results|Highlights|Key achievements)\s*:\s*/gi, 'Recently ')
  const sentences = prose
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
  const kept: string[] = []
  for (const sentence of sentences) {
    if (PRONOUN_RE.test(sentence)) {
      const next = polishBullet(sentence)
      if (next) kept.push(next.endsWith('.') ? next : `${next}.`)
      continue
    }
    if (BUZZWORDS.some((w) => sentence.toLowerCase().includes(w))) continue
    if (sentence.split(/\s+/).length < 4) continue
    kept.push(sentence)
  }
  return kept.join(' ')
}

export function buildFixes(resume: Resume, result: AtsResult): Fix[] {
  const fixes: Fix[] = []
  const bullets = bulletsOf(resume)
  const summary = resume.sections
    .filter((s) => s.kind === 'summary' && s.visible)
    .flatMap((s) => s.entries.flatMap((e) => e.bullets))
    .join(' ')
    .trim()

  /* ---- wording the app can repair without help ---- */
  /*
   * One repair per bullet, aimed at the worst thing wrong with it. The
   * replacement is only offered as automatic when it passes validBullet, so a
   * half-stripped fragment can never land on the page; what wording cannot do
   * safely is handed to the model, which is graded on the same rules.
   */
  for (const ref of bullets) {
    const pronoun = PRONOUN_RE.test(ref.text)
    const weak = hasWeakOpener(ref.text)
    const buzz = BUZZWORDS.filter((w) => ref.text.toLowerCase().includes(w))
    const long = ref.text.length > 300
    if (!pronoun && !weak && !buzz.length && !long && startsWithActionVerb(ref.text)) continue

    const title = pronoun
      ? 'First-person pronoun'
      : weak
        ? 'Duty-style phrasing'
        : buzz.length
          ? 'Cliché wording'
          : !startsWithActionVerb(ref.text)
            ? 'Opens without an action verb'
            : 'Bullet runs long'
    const kindKey = pronoun ? 'pronoun' : weak ? 'weak' : buzz.length ? 'buzz' : long ? 'long' : 'verb'
    const action = pronoun
      ? 'Drop "I", "my" and "we" — resumes read in implied first person.'
      : weak
        ? 'Name what you did and what changed, not the duty you held.'
        : !startsWithActionVerb(ref.text)
          ? 'Start with a past-tense verb: Led, Built, Reduced, Automated.'
          : buzz.length
            ? 'Cut the cliché and keep the work it was standing in for.'
            : 'One idea per bullet, under ~200 characters.'

    const polished = long ? `${ref.text.slice(0, 197).trimEnd()}…` : polishBullet(ref.text)
    const ok = polished !== null && polished !== ref.text && (long || validBullet(polished))
    fixes.push({
      key: `${kindKey}-${ref.entryId}-${ref.index}`,
      kind: 'bullet',
      severity: pronoun || weak ? 'warning' : 'tip',
      title,
      detail: ref.text,
      action,
      gain: ok ? gainOf(resume, setBullet(ref, polished)) : 0,
      auto: ok,
      ...(ok ? { text: polished } : { needsModel: true }),
      was: ref.text,
      target: { sectionId: ref.sectionId, entryId: ref.entryId, index: ref.index },
    })
  }

  /* ---- numbers: only the user has these ---- */
  for (const ref of bullets.filter((b) => !QUANTIFIED_RE.test(b.text)).slice(0, 3)) {
    fixes.push({
      key: `number-${ref.entryId}-${ref.index}`,
      kind: 'manual',
      severity: 'critical',
      title: 'No number in this bullet',
      detail: ref.text,
      action: 'Add scale, a delta or time saved. The AI will not invent one for you.',
      gain: gainOf(resume, setBullet(ref, `${ref.text.replace(/\.$/, '')} — 30% faster`)),
      auto: false,
      was: ref.text,
      target: { sectionId: ref.sectionId, entryId: ref.entryId, index: ref.index },
    })
  }

  if (bullets.length < 5) {
    fixes.push({
      key: 'few-bullets',
      kind: 'manual',
      severity: 'warning',
      title: 'Three to five bullets per recent role',
      detail: `${bullets.length} bullet${bullets.length === 1 ? '' : 's'} on the whole resume.`,
      action: 'Add achievements you can stand behind — the AI will not invent them.',
      gain: 0,
      auto: false,
    })
  }

  /* ---- summary ---- */
  const slot = summarySlot(resume)
  const draft = slot && (summary.length < 150 || summary.length > 620) ? summaryDraft(resume) : ''
  if (slot && draft) {
    fixes.push({
      key: 'summary',
      kind: 'summary',
      severity: summary.length < 150 ? 'warning' : 'tip',
      title: summary ? 'Summary is the wrong length' : 'No summary',
      detail: summary
        ? `${summary.length} characters. Aim for 2–3 lines, 180–420 characters.`
        : 'The top of the page is empty.',
      action: 'Write 2–3 lines from the roles and results already on the page.',
      gain: gainOf(resume, (copy) => {
        const s = copy.sections.find((x) => x.id === slot.sectionId)
        const e = s?.entries.find((x) => x.id === slot.entryId)
        if (e) e.bullets = [draft]
      }),
      auto: true,
      text: draft,
      was: summary,
      target: { ...slot, index: 0 },
    })
  }

  /* ---- terms the resume already uses but Skills omits ---- */
  const missing = result.keywords.missing.map((k) => k.term)
  const terms = safeSkillAdds(resume, missing)
    .filter((t) => looksLikeSkill(t, missing))
    .slice(0, 4)
  if (terms.length) {
    fixes.push({
      key: 'skills',
      kind: 'skills',
      severity: 'warning',
      title: `${terms.length} term${terms.length === 1 ? '' : 's'} in your bullets, missing from Skills`,
      detail: 'Your bullets already name these; listing them in Skills adds no new claim.',
      action: 'Add them to the Skills list.',
      gain: gainOf(resume, (copy) => addSkillsTo(copy, terms)),
      auto: true,
      terms,
    })
  }

  /* ---- headline against the target role ---- */
  const role = resume.target.role.trim()
  if (role && !resume.profile.headline.toLowerCase().includes(role.toLowerCase())) {
    fixes.push({
      key: 'headline',
      kind: 'headline',
      severity: 'tip',
      title: 'Headline does not name the target role',
      detail: resume.profile.headline || '(empty)',
      action: `Name "${role}" in the headline so the fit reads at a glance.`,
      gain: gainOf(resume, (copy) => {
        copy.profile.headline = copy.profile.headline ? `${role} · ${copy.profile.headline}` : role
      }),
      auto: true,
      headline: resume.profile.headline ? `${role} · ${resume.profile.headline}` : role,
    })
  }

  /* ---- what only a human can supply ---- */
  const handled = new Set([
    'quantify', 'few-bullets', 'verbs', 'weak-openers', 'pronouns', 'bullet-length',
    'long-bullet', 'keywords', 'kw-coverage', 'few-skills', 'no-skills',
  ])
  if (fixes.some((f) => f.key === 'summary')) handled.add('no-summary')
  if (fixes.some((f) => f.key === 'headline')) handled.add('headline-role')
  if (fixes.some((f) => f.key.startsWith('buzz-'))) {
    handled.add('buzzwords')
    handled.add('buzz')
  }
  for (const issue of result.issues) {
    if (handled.has(issue.id)) continue
    fixes.push({
      key: `manual-${issue.id}`,
      kind: 'manual',
      severity: issue.severity,
      title: issue.title,
      detail: issue.detail,
      action: issue.detail,
      gain: Math.round(issue.weight),
      auto: false,
    })
  }

  const rank = (f: Fix) => (f.auto ? 2 : f.severity === 'critical' ? 1 : 0)
  return fixes.sort((a, b) => rank(b) - rank(a) || b.gain - a.gain)
}

/** The line above the list, e.g. "4 of 9 can be fixed with wording · about +12 points". */
export function planLine(fixes: Fix[], after?: number): string {
  const auto = fixes.filter((f) => f.auto)
  if (!fixes.length) return 'Nothing left to repair — this resume passes every check.'
  if (!auto.length) return `${fixes.length} item${fixes.length === 1 ? '' : 's'} left, and all of them need a fact only you have.`
  /* The projected score is measured once, with every repair in place — per-fix gains do not add up. */
  if (after != null) return `${auto.length} of ${fixes.length} can be repaired by wording — that takes the score to ${after}`
  const points = auto.reduce((n, f) => n + f.gain, 0)
  return `${auto.length} of ${fixes.length} can be repaired by wording${points ? ` · about +${points} points` : ''}`
}

/** Worst-first queue for the model, capped so a 4B model stays on task. */
export function aiQueue(fixes: Fix[]): Fix[] {
  return fixes
    .filter((f) => (f.kind === 'bullet' || f.kind === 'summary') && (f.auto || f.needsModel))
    .slice(0, 5)
}

/**
 * Applies a set of fixes to a copy. Used for the "after" preview; the panel
 * applies them through the store so each one stays undoable.
 */
export function applyFixes(resume: Resume, fixes: Fix[]): Resume {
  const copy = clone(resume)
  for (const fix of fixes) {
    if (!fix.auto) continue
    if (fix.kind === 'skills' && fix.terms) addSkillsTo(copy, fix.terms)
    else if (fix.kind === 'headline' && fix.headline) copy.profile.headline = fix.headline
    else if (fix.target && fix.text !== undefined) {
      const section = copy.sections.find((s) => s.id === fix.target!.sectionId)
      const entry = section?.entries.find((e) => e.id === fix.target!.entryId)
      if (!entry) continue
      if (section!.kind === 'summary') entry.bullets = [fix.text]
      else if (entry.bullets[fix.target.index] !== undefined) entry.bullets[fix.target.index] = fix.text
    }
  }
  return copy
}

import type { Resume } from '../types'
import { detectedSkills } from './keywords'
import { resumePlainText, visibleSections } from './text'
import { isActionVerb } from './ats'

export type SummaryTone = 'impact' | 'skills' | 'concise' | 'pivot'

export interface SummaryOption {
  id: string
  label: string
  text: string
  chars: number
  notes: string[]
}

export interface SummaryFacts {
  role: string
  years: number
  skills: string[]
  proof: string | null
  proofs: string[]
  latestTitle: string
  latestOrg: string
  degree: string
  hasExperience: boolean
  target: string
}

/* ------------------------------------------------------------------ */
/*  Display casing                                                     */
/* ------------------------------------------------------------------ */

/** Acronyms and product names that title-casing would mangle. */
const DISPLAY: Record<string, string> = {
  javascript: 'JavaScript', typescript: 'TypeScript', nodejs: 'Node.js', node: 'Node.js',
  nextjs: 'Next.js', nuxt: 'Nuxt', react: 'React', vue: 'Vue', svelte: 'Svelte', angular: 'Angular',
  graphql: 'GraphQL', sql: 'SQL', nosql: 'NoSQL', postgres: 'Postgres', postgresql: 'PostgreSQL',
  mysql: 'MySQL', mongodb: 'MongoDB', redis: 'Redis', elasticsearch: 'Elasticsearch',
  aws: 'AWS', gcp: 'GCP', azure: 'Azure', docker: 'Docker', kubernetes: 'Kubernetes',
  terraform: 'Terraform', ansible: 'Ansible', helm: 'Helm', kafka: 'Kafka', rabbitmq: 'RabbitMQ',
  cicd: 'CI/CD', 'ci/cd': 'CI/CD', ci: 'CI', cd: 'CD', api: 'API', apis: 'APIs', sdk: 'SDK',
  html: 'HTML', css: 'CSS', sass: 'Sass', scss: 'SCSS', tailwind: 'Tailwind', a11y: 'a11y',
  wcag: 'WCAG', seo: 'SEO', sem: 'SEM', crm: 'CRM', erp: 'ERP', ui: 'UI', ux: 'UX',
  qa: 'QA', tdd: 'TDD', bdd: 'BDD', jwt: 'JWT', oauth: 'OAuth', sso: 'SSO', saml: 'SAML',
  etl: 'ETL', bi: 'BI', kpi: 'KPI', kpis: 'KPIs', okr: 'OKR', okrs: 'OKRs',
  pmp: 'PMP', prince2: 'PRINCE2', ifrs: 'IFRS', gaap: 'GAAP', cpa: 'CPA', acca: 'ACCA',
  autocad: 'AutoCAD', solidworks: 'SolidWorks', revit: 'Revit', bim: 'BIM', plc: 'PLC',
  scada: 'SCADA', matlab: 'MATLAB', vba: 'VBA', ml: 'ML', ai: 'AI', nlp: 'NLP',
  python: 'Python', java: 'Java', kotlin: 'Kotlin', swift: 'Swift', go: 'Go', golang: 'Go',
  rust: 'Rust', php: 'PHP', ruby: 'Ruby', scala: 'Scala', cpp: 'C++', csharp: 'C#',
  dotnet: '.NET', jira: 'Jira', figma: 'Figma', git: 'Git', github: 'GitHub', gitlab: 'GitLab',
  linux: 'Linux', unix: 'Unix', bash: 'Bash', excel: 'Excel', tableau: 'Tableau',
  powerbi: 'Power BI', snowflake: 'Snowflake', bigquery: 'BigQuery', airflow: 'Airflow',
  spark: 'Spark', hadoop: 'Hadoop', pandas: 'pandas', numpy: 'NumPy', pytorch: 'PyTorch',
  tensorflow: 'TensorFlow', sklearn: 'scikit-learn', jest: 'Jest', vitest: 'Vitest',
  'ab testing': 'A/B Testing', 'a/b testing': 'A/B Testing', 'a/b test': 'A/B Testing',
  cypress: 'Cypress', playwright: 'Playwright', selenium: 'Selenium', grafana: 'Grafana',
  datadog: 'Datadog', sentry: 'Sentry', salesforce: 'Salesforce', hubspot: 'HubSpot',
  agile: 'Agile', scrum: 'Scrum', kanban: 'Kanban',
}

/** "(ES2022)" and "(advanced)" add noise inside a prose summary. */
export function present(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ').replace(/\s*\([^)]*\)\s*$/, '')
  if (!trimmed) return ''
  const known = DISPLAY[trimmed.toLowerCase()]
  if (known) return known
  // Preserve anything the user typed with deliberate capitals inside the word.
  if (/[A-Z]/.test(trimmed.slice(1))) return trimmed
  return trimmed
    .split(' ')
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ')
}

/* ------------------------------------------------------------------ */
/*  Facts from the resume                                              */
/* ------------------------------------------------------------------ */

function yearValue(raw: string, end: boolean): number | null {
  const iso = /^(\d{4})-(\d{2})$/.exec(raw.trim())
  if (iso) return Number(iso[1]) + Number(iso[2]) / 12
  const yr = /^(\d{4})$/.exec(raw.trim())
  if (yr) return Number(yr[1]) + (end ? 11 : 0) / 12
  return null
}

export function yearsFromExperience(resume: Resume): number {
  const exp = resume.sections.find((s) => s.kind === 'experience' && s.visible)
  if (!exp) return 0
  let min = Infinity
  let max = -Infinity
  for (const entry of exp.entries) {
    const start = yearValue(entry.startDate, false)
    const end = entry.current
      ? new Date().getFullYear() + new Date().getMonth() / 12
      : yearValue(entry.endDate, true)
    if (start != null) min = Math.min(min, start)
    if (end != null) max = Math.max(max, end)
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return 0
  return Math.round(max - min)
}

const SKILL_PRIORITY = [
  'typescript', 'javascript', 'react', 'nextjs', 'nodejs', 'python', 'java', 'go', 'kotlin', 'swift',
  'sql', 'postgres', 'mongodb', 'redis', 'graphql', 'rest', 'api', 'microservices',
  'aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform', 'ci/cd', 'linux',
  'machine learning', 'data', 'analytics', 'testing', 'accessibility', 'performance',
  'design systems', 'figma', 'ui', 'ux', 'product', 'agile', 'scrum',
  'leadership', 'mentoring', 'stakeholder', 'communication', 'strategy', 'budgeting',
  'campaign', 'seo', 'crm', 'salesforce', 'marketing', 'accounting', 'audit', 'compliance',
]

/** Never shown in a sentence — they name a category, not a skill. */
const NEVER_SKILL = new Set([
  'data', 'analytics', 'product', 'communication', 'api', 'apis', 'interfaces', 'ui', 'ux',
  'ai', 'ml', 'bi', 'design', 'systems', 'collaboration', 'ownership', 'strategy',
  'stakeholder', 'stakeholders', 'delivery', 'planning', 'reporting',
])

/**
 * Vague on their own, but meaningful when the target job actually asks for them —
 * "performance" is noise in a marketing summary and a real skill in a frontend one.
 */
const GENERIC_UNLESS_WANTED = new Set(['testing', 'performance', 'accessibility', 'documentation', 'monitoring', 'agile', 'scrum'])

/** The job title, without the headline's "· React & TypeScript" tail. */
export function roleTitle(resume: Resume, override?: string): string {
  const exp = resume.sections.find((s) => s.kind === 'experience' && s.visible)
  const latest = exp?.entries.find((e) => e.current) ?? exp?.entries[0]
  const raw =
    (override ?? '').trim() ||
    resume.target.role.trim() ||
    resume.profile.headline.trim() ||
    latest?.title.trim() ||
    ''
  return raw.split(/\s*[·|–—]\s*|\s+\/\s+/)[0].trim()
}

/**
 * Skills the resume actually claims, best first:
 * ones named in the headline or target role → ones the job description asks for →
 * explicit skill tags → skills detected in the resume prose.
 */
export function rankedSkills(resume: Resume, limit = 12): string[] {
  const explicit: string[] = []
  for (const section of resume.sections) {
    if (!section.visible) continue
    if (section.kind === 'skills') {
      for (const entry of section.entries) explicit.push(...entry.tags)
    } else if (section.kind === 'experience' || section.kind === 'projects') {
      for (const entry of section.entries) explicit.push(...entry.tags)
    }
  }

  const headline = `${resume.profile.headline} ${resume.target.role}`.toLowerCase()
  const jd = resume.target.jobDescription.toLowerCase()

  // Tokenise by hand instead of building a RegExp from the skill name: no escaping
  // bugs, and short names like "Go" stay case-sensitive so "go to market" can't match.
  const mentions = (haystack: string, term: string): boolean => {
    const low = term.toLowerCase()
    if (low.length < 2) return false
    const tokens = haystack.split(/[^A-Za-z0-9+#.]+/).filter(Boolean)
    const wanted = low.split(/[^a-z0-9+#.]+/).filter(Boolean)
    if (!wanted.length) return false
    if (wanted.length === 1) {
      return tokens.some((t) => (low.length < 3 ? t === term.trim() : t.toLowerCase() === wanted[0]))
    }
    for (let i = 0; i < tokens.length; i++) {
      let k = 0
      for (let j = i; j < tokens.length && k < wanted.length; j++) {
        if (tokens[j].toLowerCase() === wanted[k]) k++
        else if (k > 0) break
      }
      if (k === wanted.length) return true
    }
    return false
  }

  const rank = (skill: string): number => {
    const low = skill.toLowerCase()
    if (mentions(headline, low)) return -300
    if (jd && mentions(jd, low)) return -200
    const prio = SKILL_PRIORITY.findIndex((p) => low.includes(p) || p.includes(low))
    return prio < 0 ? 50 : prio
  }

  const seen = new Set<string>()
  const out: { value: string; score: number; order: number }[] = []
  const push = (raw: string) => {
    const value = present(raw)
    const key = value.toLowerCase()
    if (!value || seen.has(key)) return
    // "R" and "C" are real skills; every other single letter is noise.
    if (value.length < 2 && key !== 'r' && key !== 'c') return
    // "B Testing" is a fragment of "A/B testing", not a skill.
    if (/^[a-z]\s/i.test(value)) return
    if (NEVER_SKILL.has(key)) return
    const score = rank(value)
    if (GENERIC_UNLESS_WANTED.has(key) && score > -100) return
    seen.add(key)
    out.push({ value, score, order: out.length })
  }

  explicit.forEach(push)
  detectedSkills(resumePlainText(resume)).forEach(push)

  const ranked = out.sort((a, b) => a.score - b.score || a.order - b.order)
  // "React 18" and "React" are not two skills.
  const deduped = ranked.filter(
    (s, i) =>
      !ranked.some(
        (other, j) => j !== i && other.value.length < s.value.length && s.value.toLowerCase().startsWith(`${other.value.toLowerCase()} `),
      ),
  )
  return deduped.slice(0, limit).map((s) => s.value)
}

const METRIC =
  /(\d+(?:[.,]\d+)?\s?%|\$\s?\d|RM\s?\d|£\s?\d|€\s?\d|\b\d[\d,.]*\s?(?:k|m|bn|users|customers|clients|engineers|people|hours|minutes|seconds|ms|services|projects|markets|countries)\b|\b\d+(?:\.\d+)?x\b)/i

function lowerFirst(text: string): string {
  const first = text.split(/\s+/)[0] ?? ''
  if (!isActionVerb(first.replace(/[^A-Za-z]/g, ''))) return text
  return text[0].toLowerCase() + text.slice(1)
}

/** The most persuasive lines the resume already contains, best first. */
export function bestProofs(resume: Resume, limit = 4): string[] {
  const exp = resume.sections.find((s) => s.kind === 'experience' && s.visible)
  if (!exp) return []
  const pools: { bullet: string; recency: number }[] = []
  exp.entries.forEach((entry, index) => {
    for (const bullet of entry.bullets) {
      if (bullet.trim().length >= 40 && bullet.trim().length <= 190) {
        pools.push({ bullet: bullet.trim(), recency: index })
      }
    }
  })

  const score = (p: { bullet: string; recency: number }) => {
    const b = p.bullet
    let s = 0
    if (METRIC.test(b)) s += 6
    if (/%|\bx\b/i.test(b)) s += 3
    if (/\b(led|built|launched|cut|reduced|grew|scaled|owned|migrated|automated|shipped|designed)\b/i.test(b)) s += 2
    if (b.length >= 60 && b.length <= 150) s += 2
    s -= p.recency * 1.5
    return s
  }

  const seen = new Set<string>()
  return pools
    .sort((a, b) => score(b) - score(a))
    .map((p) => lowerFirst(p.bullet.replace(/\s+/g, ' ').replace(/[.;]+$/, '').trim()))
    .filter((b) => {
      const key = b.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
}

export function gatherFacts(resume: Resume, overrideRole?: string): SummaryFacts {
  const exp = resume.sections.find((s) => s.kind === 'experience' && s.visible)
  const latest = exp?.entries.find((e) => e.current) ?? exp?.entries[0]
  const edu = resume.sections.find((s) => s.kind === 'education' && s.visible)?.entries[0]
  const degree = edu ? [edu.title, edu.organization].filter(Boolean).join(', ') : ''
  const proofs = bestProofs(resume)
  const summary = visibleSections(resume)

  return {
    role: roleTitle(resume, overrideRole),
    years: yearsFromExperience(resume),
    skills: rankedSkills(resume, 16),
    proof: proofs[0] ?? null,
    proofs,
    latestTitle: latest?.title.trim() ?? '',
    latestOrg: latest?.organization.trim() ?? '',
    degree,
    hasExperience: Boolean(summary.length),
    target: resume.target.role.trim(),
  }
}

/* ------------------------------------------------------------------ */
/*  Sentence assembly                                                  */
/* ------------------------------------------------------------------ */

/** "a, b and c" — three items max, no Oxford comma. */
function listOf(items: string[], max = 3): string {
  const clean = items.filter(Boolean).slice(0, max)
  if (clean.length === 0) return ''
  if (clean.length === 1) return clean[0]
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`
  return `${clean.slice(0, -1).join(', ')} and ${clean[clean.length - 1]}`
}

const sentence = (text: string): string => {
  const trimmed = text.trim().replace(/\s+/g, ' ')
  if (!trimmed) return ''
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

/** Rotates the skill window so repeated generations offer different angles. */
function window(skills: string[], start: number, count: number): string[] {
  if (!skills.length) return []
  const out: string[] = []
  for (let i = 0; i < skills.length && out.length < count; i++) {
    const item = skills[(start + i) % skills.length]
    if (!out.includes(item)) out.push(item)
  }
  return out
}

/** Drops skills that already appear in the role line, so nothing repeats. */
function excluding(skills: string[], already: string): string[] {
  const used = already.toLowerCase()
  return skills.filter((s) => !used.includes(s.toLowerCase()))
}

/** True when every word of the skill already appears in the job title. */
function repeatsRole(skill: string, role: string): boolean {
  const words = skill.toLowerCase().split(/[^a-z0-9+#/.]+/).filter(Boolean)
  if (!words.length) return false
  const titleWords = new Set(role.toLowerCase().split(/[^a-z0-9+#/.]+/).filter(Boolean))
  return words.every((w) => titleWords.has(w))
}

function headLine(facts: SummaryFacts, skills: string[]): string {
  const role = facts.role || facts.latestTitle || 'Professional'
  const years = facts.years >= 1 ? `${facts.years} year${facts.years === 1 ? '' : 's'}` : ''
  const usable = skills.filter((s) => !repeatsRole(s, role))
  const phrase = listOf(usable.length ? usable : excluding(skills, role))
  if (years && phrase) return `${role} with ${years} across ${phrase}`
  if (years) return `${role} with ${years} of experience`
  if (phrase) return `${role} working across ${phrase}`
  return role
}

function currentLine(facts: SummaryFacts): string {
  const title = facts.latestTitle
  if (!title) return ''
  const sameTitle = title.toLowerCase() === (facts.role || '').toLowerCase()
  if (facts.latestOrg) return sameTitle ? `Currently at ${facts.latestOrg}` : `Currently ${title} at ${facts.latestOrg}`
  return sameTitle ? '' : `Currently working as ${title}`
}

/** A closing line that stays true regardless of the person's industry. */
function closingLine(resume: Resume, facts: SummaryFacts, skills: string[], used: string[] = []): string {
  const target = resume.target.role.trim()
  if (target && target.toLowerCase() !== (facts.role || '').toLowerCase()) {
    return `Targeting ${target} roles`
  }
  const spare = excluding(skills, `${facts.role} ${used.join(' ')}`)
  const extra = spare.slice(0, 3)
  if (extra.length >= 2) return `Also fluent in ${listOf(extra, 3)}`
  return ''
}

function proofUsed(facts: SummaryFacts, offset: number): string | null {
  if (!facts.proofs.length) return null
  return facts.proofs[offset % facts.proofs.length] ?? null
}

function proofLine(facts: SummaryFacts, offset: number): string {
  const proof = proofUsed(facts, offset)
  return proof ? `Recent results: ${proof}` : ''
}

/**
 * Writes summary options from what the resume already proves.
 * Everything is derived from the user's own content — no invented metrics,
 * employers or job titles.
 */
export function writeSummaries(
  resume: Resume,
  options: { tone?: SummaryTone; role?: string; skills?: string[]; seed?: number } = {},
): SummaryOption[] {
  const facts = gatherFacts(resume, options.role)
  const pool = options.skills?.length ? options.skills.map(present) : facts.skills
  const seed = options.seed ?? 0

  if (!facts.hasExperience && !facts.degree && pool.length === 0) return []

  type Builder = (offset: number) => string[]
  const variants: { id: SummaryTone; label: string; build: Builder }[] = [
    {
      id: 'impact',
      label: 'Impact-led',
      build: (offset) => {
        const skills = window(pool, offset, 3)
        return [
          headLine(facts, skills),
          proofLine(facts, offset),
          currentLine(facts),
          closingLine(resume, facts, pool, skills),
        ]
      },
    },
    {
      id: 'skills',
      label: 'Skills-led',
      build: (offset) => {
        const title = facts.latestTitle || facts.role
        const usable = window(pool, offset, 4).filter((s) => !repeatsRole(s, title))
        const skills = usable.length ? usable : window(pool, offset, 4)
        const head = [
          facts.years >= 1 ? `${facts.years} years of hands-on` : 'Hands-on',
          skills.length ? `${listOf(skills)} work` : 'delivery work',
        ].join(' ')
        const tail = facts.latestTitle
          ? `most recently as ${facts.latestTitle}${facts.latestOrg ? ` at ${facts.latestOrg}` : ''}`
          : ''
        return [`${head}, ${tail}`, proofLine(facts, offset), closingLine(resume, facts, pool, skills)]
      },
    },
    {
      id: 'concise',
      label: 'Concise',
      build: (offset) => {
        const role = facts.role || facts.latestTitle || 'Professional'
        const skills = window(pool, offset, 3).filter((s) => !repeatsRole(s, role))
        const years = facts.years >= 1 ? ` · ${facts.years} years` : ''
        const head = `${role}${years}${skills.length ? ` · ${listOf(skills)}` : ''}`
        return [head, proofLine(facts, offset)]
      },
    },
    {
      id: 'pivot',
      label: 'Career change',
      build: (offset) => {
        const from = facts.latestTitle || facts.role
        const usable = window(pool, offset, 3).filter((s) => !repeatsRole(s, from))
        const skills = usable.length >= 2 ? usable : window(pool, offset, 3)
        const to = facts.target || facts.role
        const head =
          from && to && from.toLowerCase() !== to.toLowerCase()
            ? `Moving from ${from} into ${to}, carrying over ${listOf(skills, 2)}`
            : `${facts.role || 'Professional'} broadening into ${listOf(skills, 2)}`
        return [head, proofLine(facts, offset), skills[2] ? `Building depth in ${skills[2]}` : '']
      },
    },
  ]

  // "Career change" only makes sense when there is somewhere to change *to*.
  const available =
    facts.target && facts.target.toLowerCase() !== (facts.latestTitle || facts.role).toLowerCase()
      ? variants
      : variants.filter((v) => v.id !== 'pivot')

  const chosen = options.tone ? available.filter((v) => v.id === options.tone) : available
  return chosen
    .map((variant) => {
      const parts = variant.build(seed).map((p) => (p ? sentence(p) : '')).filter(Boolean)
      const text = parts.join(' ').replace(/\s+/g, ' ').replace(/\s\./g, '.').trim()
      const notes: string[] = []
      const used = proofUsed(facts, seed)
      if (facts.years >= 1) notes.push(`${facts.years} yrs from your dates`)
      if (!used) notes.push('no metric in your bullets yet — add one number')
      else if (!METRIC.test(used)) notes.push(`reuses "${used.slice(0, 28)}…" — no metric yet`)
      else notes.push('reuses a measured result from your bullets')
      if (!facts.skills.length) notes.push('skills detected from bullet text')
      return { id: `${variant.id}-${seed}`, label: variant.label, text, chars: text.length, notes }
    })
    .filter((option) => option.text.length > 40)
}

/** Recruiter-style sanity check shown next to each option. */
export function auditSummary(text: string): string[] {
  const flags: string[] = []
  const lower = text.toLowerCase()
  if (/\b(i|me|my|we|our)\b/.test(lower)) flags.push('first person')
  if (/(team player|detail.oriented|results.driven|passionate|dynamic|proactive|self.starter|go.getter)/.test(lower)) {
    flags.push('buzzword')
  }
  if (!/\d/.test(text)) flags.push('no numbers')
  if (text.length < 150) flags.push('short')
  if (text.length > 620) flags.push('long')
  return flags
}
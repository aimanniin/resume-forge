import type { KeywordHit } from '../types'

/** Function words + recruiter boilerplate that carries no signal. */
const STOPWORDS = new Set(
  `a about above across after again against all also am an and any are as at be because been before being below
  between both but by can cannot could did do does doing down during each either else ever every few for from further
  get gets getting got had has have having he her here hers herself him himself his how however i if in into is it its
  itself just let like made make makes making many may me might more most much must my myself need needs no nor not now
  of off on once only or other others ought our ours ourselves out over own per rather same she should so some such than
  that the their theirs them themselves then there these they this those through to too under until up upon us very was
  we were what when where whether which while who whom why will with within without would yet you your yours yourself
  able ability across additionally advantage advantageous applicant applicants apply applying available background based
  become candidate candidates company cover cover letter criteria day days degree desirable duties eligible employee
  employees employer employment ensure ensuring environment etc excellent experience experienced familiarity familiar
  following full get great high highly hire hiring ideal including individual job join knowledge looking lookingfor lot
  minimum month months nice opportunity opportunities optional plus position positions preferred previous proven
  qualification qualifications qualified related relevant require required requirement requirements role roles salary
  seeking similar skill skills someone strong successful successfuly team teams technologies thing things time times
  using various want well will within work working works year years youll youre weve team player fast paced
  fast-paced self starter detail oriented detail-oriented results driven results-driven etc
  understanding understandingof proficient proficiency handson solid depth familiaritywith exposure
  collaborate collaborating collaboration accessible interfaces consistent professional mindset capacity
  plus nice bonus track record hand hands`.split(/\s+/),
)

/** Common hard skills — matched specially so they rank above prose. */
export const SKILL_LEXICON = new Set(
  `javascript typescript react nextjs angular vue svelte  node nodejs express nestjs graphql api apis
  python java kotlin swift go golang rust php ruby rails c cpp csharp dotnet scala elixir haskell r matlab
  html css sass scss tailwind bootstrap materialui redux zustand mobx reactquery jest vitest mocha cypress
  playwright selenium testing unit integration e2e tdd bdd ci cd cicd jenkins github actions gitlab
  docker kubernetes terraform ansible helm aws azure gcp cloud serverless lambda ec2 s3 cloudfront rds
  postgres postgresql mysql mongodb redis elasticsearch dynamodb sqlite sql nosql kafka rabbitmq sqs
  microservices monolith architecture serverless security oauth jwt saml sso encryption
  apis
  accessibility wcag aria a11y performance webvitals seo analytics ab testing experimentation
  figma sketch adobe xd photoshop illustrator design systems ux ui prototyping wireframing
  agile scrum kanban jira confluence git github gitlab bitbucket linux unix bash shell
  machine learning ml ai deep learning nlp tensorflow pytorch sklearn pandas numpy spark hadoop airflow
  etl data warehouse snowflake bigquery tableau powerbi looker excel
  product management roadmap stakeholder discovery user research okrs kpi metrics
  accounting auditing tax ifrs gaap budgeting forecasting reconciliation payroll
  marketing seo sem content social crm salesforce hubspot pipeline b2b b2c
  project management prince2 pmp risk governance procurement vendor
  nursing clinical patient triage medication ward infection
  teaching curriculum pedagogy assessment lesson planning classroom
  autocad solidworks revit bim cad matlab simulink plc scada
  legal litigation contract compliance drafting due diligence
  communication leadership mentoring stakeholder collaboration ownership
  documentation troubleshooting debugging observability monitoring grafana datadog sentry
  python sqlite vba powerquery powerapps`.split(/\s+/),
)

const BOILERPLATE_BOOST = 1
const SKILL_BOOST = 1.9
const GENERIC_PENALTY = 0.45

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9+#./]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const TOKEN_RE = /[a-z0-9][a-z0-9+#/.-]*/g

export function tokenize(text: string): string[] {
  return normalize(text).match(TOKEN_RE) ?? []
}

export function stem(word: string): string {
  let w = word
  if (w.length > 5 && w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.length > 4 && w.endsWith('ing')) {
    w = w.slice(0, -3)
    if (/([b-df-hj-np-tv-z])\1$/.test(w)) w = w.slice(0, -1)
    return w
  }
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2)
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2)
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}

interface Candidate {
  term: string
  display: string
  count: number
  weight: number
  bigram: boolean
}

/** Extract weighted, de-duplicated keyword candidates from a job description. */
export function extractKeywords(jd: string, limit = 28): Candidate[] {
  const tokens = tokenize(jd)
  if (!tokens.length) return []
  const uni = new Map<string, number>()
  const bi = new Map<string, number>()

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t.length < 2 || /^\d+$/.test(t)) continue
    if (!STOPWORDS.has(t)) uni.set(t, (uni.get(t) ?? 0) + 1)
    const n = tokens[i + 1]
    if (!n) continue
    if (STOPWORDS.has(t) || STOPWORDS.has(n)) continue
    if (t.length < 3 || n.length < 3) continue
    const phrase = `${t} ${n}`
    bi.set(phrase, (bi.get(phrase) ?? 0) + 1)
  }

  const candidates: Candidate[] = []
  for (const [term, count] of bi) {
    if (count < 2) continue
    const [a, b] = term.split(' ')
    const weight =
      (SKILL_LEXICON.has(a) || SKILL_LEXICON.has(b) ? SKILL_BOOST : BOILERPLATE_BOOST) *
      (STOPWORDS.has(a) || STOPWORDS.has(b) ? GENERIC_PENALTY : 1) *
      2
    candidates.push({ term, display: term, count, weight, bigram: true })
  }
  for (const [term, count] of uni) {
    if (term.length < 3) continue
    const inBigram = candidates.some((c) => c.term.includes(term))
    const isSkill = SKILL_LEXICON.has(term)
    let weight = isSkill ? SKILL_BOOST : BOILERPLATE_BOOST
    if (!isSkill && !inBigram) weight *= 0.85
    if (inBigram && !isSkill) continue
    candidates.push({ term, display: term, count, weight, bigram: false })
  }

  const seen = new Set<string>()
  return candidates
    .sort((a, b) => b.count * b.weight - a.count * a.weight || b.term.length - a.term.length)
    .filter((c) => {
      const key = stem(c.term)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
}

interface Haystack {
  tokens: string[]
  stemmed: string[]
  joined: string
  /** All tokens with spaces removed — catches "frontend" vs "front end". */
  compact: string
}

function buildHaystack(text: string): Haystack {
  const tokens = tokenize(text)
  return {
    tokens,
    stemmed: tokens.map(stem),
    joined: ` ${tokens.join(' ')} `,
    compact: tokens.join(''),
  }
}

/** Exact or inflected match of a term against the resume text. */
export function matchTerm(term: string, hay: Haystack): { matched: boolean; partial: boolean } {
  const parts = tokenize(term)
  if (!parts.length) return { matched: false, partial: false }

  if (parts.length === 1) {
    const [p] = parts
    if (hay.joined.includes(` ${p} `)) return { matched: true, partial: false }
    const s = stem(p)
    if (s.length >= 3 && hay.stemmed.includes(s)) return { matched: true, partial: true }
    return { matched: false, partial: false }
  }

  // Multi-word: allow small gaps and inflections, e.g. "design systems" in
  // "design system at scale".
  const target = parts.map(stem)
  for (let i = 0; i < hay.stemmed.length; i++) {
    if (hay.stemmed[i] !== target[0] && hay.tokens[i] !== parts[0]) continue
    let k = 1
    let j = i + 1
    let gaps = 0
    while (j < hay.stemmed.length && k < target.length && gaps <= 2) {
      if (hay.stemmed[j] === target[k]) {
        k++
        gaps = 0
      } else {
        gaps++
      }
      j++
    }
    if (k === target.length) return { matched: true, partial: i + 1 !== j - target.length + 1 }
  }
  const loose = parts.every((p) => hay.stemmed.includes(stem(p)))
  if (loose) return { matched: true, partial: true }

  // "front end" ≡ "frontend", "design systems" ≡ "designsystems"
  const compactTerm = parts.join('')
  if (compactTerm.length >= 5 && hay.compact.includes(compactTerm)) return { matched: true, partial: false }

  return { matched: false, partial: false }
}

/** True when the given free text mentions the term (any inflection). */
export function textMentions(text: string, term: string): boolean {
  return matchTerm(term, buildHaystack(text)).matched
}

export interface KeywordReport {
  hits: KeywordHit[]
  missing: KeywordHit[]
  coverage: number
  total: number
  matchedWeight: number
}

export function analyseKeywords(jd: string, resumeText: string): KeywordReport {
  const candidates = extractKeywords(jd, 34)
  const hay = buildHaystack(resumeText)
  let total = 0
  let matchedWeight = 0
  const hits: KeywordHit[] = candidates.map((c) => {
    const m = matchTerm(c.term, hay)
    total += c.weight
    if (m.matched) matchedWeight += c.weight * (m.partial ? 0.7 : 1)
    return { term: c.display, count: c.count, matched: m.matched, partial: m.partial }
  })
  const coverage = total > 0 ? Math.min(1, matchedWeight / total) : 0
  const missing = hits.filter((h) => !h.matched).sort((a, b) => b.count - a.count)
  return { hits, missing, coverage, total, matchedWeight }
}

/** Skills from the lexicon that literally appear in the text. */
export function detectedSkills(text: string): string[] {
  const hay = buildHaystack(text)
  const found: string[] = []
  for (const skill of SKILL_LEXICON) {
    if (skill.length < 3) continue
    if (matchTerm(skill, hay).matched) found.push(skill)
  }
  return Array.from(new Set(found))
}

export const isStopword = (word: string): boolean => STOPWORDS.has(word.toLowerCase())

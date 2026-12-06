/**
 * Bullet ideas for someone staring at an empty Experience box.
 *
 * Two ways in:
 *   1. suggestIdeas() — role-aware example bullets with [brackets] for the numbers
 *      only the applicant knows.
 *   2. composeBullet() — a wizard that assembles one grammatical bullet from
 *      "verb + what + result".
 *
 * Nothing here invents a fact: every suggestion is a sentence shape, and the parts
 * in [brackets] are the user's to replace. The ATS analyser already flags bullets
 * with no metric, so the placeholders nag until they are filled in.
 */

import { baseOf } from './rewrite'

export type IdeaFamily =
  | 'engineering' | 'data' | 'design' | 'product' | 'teaching'
  | 'admin' | 'sales' | 'support' | 'finance' | 'starter' | 'generic'

export type IdeaTag = 'impact' | 'ownership' | 'quality' | 'team'

export interface BulletIdea {
  id: string
  text: string
  tag: IdeaTag
  why: string
}

export const TAG_LABEL: Record<IdeaTag, string> = {
  impact: 'Impact',
  ownership: 'Ownership',
  quality: 'Quality',
  team: 'Team',
}

const FAMILY_RULES: [IdeaFamily, RegExp][] = [
  ['engineering', /\b(engineer|developer|programmer|software|front[- ]?end|back[- ]?end|full[- ]?stack|devops|sre|qa|tester|architect)\b/i],
  ['data', /\b(data|analyst|analytics|business intelligence|scientist|machine learning|ml|statistic|insight)\b/i],
  ['design', /\b(designers?|design|designing|ux|ui|researcher|illustrator)\b/i],
  ['product', /\b(product|programme manager|program manager|scrum|owner)\b/i],
  ['teaching', /\b(teacher|lecturer|tutor|trainer|instructor|educator|professor|faculty)\b/i],
  ['finance', /\b(finance|accountant|accounting|audit|tax|bookkeep|treasur)\b/i],
  ['support', /\b(support|customer service|help ?desk|service desk)\b/i],
  ['sales', /\b(sales|marketing|business development|account executive|growth|brand|communications|content)\b/i],
  ['admin', /\b(admin|coordinator|operations|clerk|secretary|officer|assistant)\b/i],
]

/** Best guess at the job family, from the title the user typed. */
export function detectFamily(title: string): IdeaFamily {
  const value = title.trim()
  if (!value) return 'starter'
  for (const [family, pattern] of FAMILY_RULES) {
    if (pattern.test(value)) return family
  }
  return 'generic'
}

type RawIdea = { text: string; tag: IdeaTag; why: string }

const IDEAS: Record<IdeaFamily, RawIdea[]> = {
  engineering: [
    { text: 'Shipped [feature] to [N] users, cutting [metric] by [%]', tag: 'impact', why: 'A release plus a number. Shows you finish things and know what changed.' },
    { text: 'Built [service] in {skill} that handles [N] requests a day at [%] uptime', tag: 'ownership', why: 'Scale and reliability are the two things reviewers scan for.' },
    { text: 'Cut [load time] from [X]s to [Y]s by [technique]', tag: 'impact', why: 'Before/after beats an adjective every time.' },
    { text: 'Wrote [N] automated tests in [framework], catching [N] regressions before release', tag: 'quality', why: 'Shows you leave the codebase safer than you found it.' },
    { text: 'Led the move from [old stack] to [new stack] with zero downtime across [N] services', tag: 'ownership', why: 'Migrations are the clearest evidence of ownership.' },
    { text: 'Owned on-call for [area], cutting incident response from [X] to [Y]', tag: 'ownership', why: 'Operational work counts; most candidates leave it out.' },
    { text: 'Reviewed [N] pull requests a month and set the team standard for [thing]', tag: 'team', why: 'Raises the people around you, not just the product.' },
    { text: 'Mentored [N] juniors; [N] shipped their first production change', tag: 'team', why: 'Concrete mentoring beats "helped the team".' },
  ],
  data: [
    { text: 'Built a [dashboard] in {skill} that [N] people open weekly to track [metric]', tag: 'impact', why: 'Adoption is the proof a dashboard was worth building.' },
    { text: 'Automated the monthly [report], saving [N] hours a week', tag: 'impact', why: 'Time saved is easy to verify and easy to respect.' },
    { text: 'Found [problem] in [dataset] that was costing [RM N] a month', tag: 'impact', why: 'Analysis that changed a number, not just a slide.' },
    { text: 'Cut [query] time from [X] to [Y] by [technique]', tag: 'quality', why: 'Shows engineering discipline inside analysis.' },
    { text: 'Owned [N] source-of-truth tables and the definitions behind [metric]', tag: 'ownership', why: 'Metric ownership is senior work; name it.' },
    { text: 'Presented findings to [audience], which changed [decision]', tag: 'team', why: 'Ties your work to a business outcome.' },
  ],
  design: [
    { text: 'Redesigned [flow], lifting [metric] by [%]', tag: 'impact', why: 'Design work lands when it moves a number.' },
    { text: 'Built a [N]-component design system in {skill}, adopted by [N] teams', tag: 'ownership', why: 'Systems work is leverage; say who uses it.' },
    { text: 'Ran [N] usability sessions; [finding] changed [decision]', tag: 'quality', why: 'Research that altered a plan, not a report that sat in a drawer.' },
    { text: 'Cut time-on-task for [journey] from [X] to [Y]', tag: 'impact', why: 'A measured usability win is rare and persuasive.' },
    { text: 'Wrote the [spec] that [N] engineers built from', tag: 'team', why: 'Shows your work survived contact with delivery.' },
  ],
  product: [
    { text: 'Owned [area] with [N] engineers and shipped [N] releases in [period]', tag: 'ownership', why: 'Scope, team size, cadence — the three things a PM is judged on.' },
    { text: 'Ran discovery with [N] customers that reshaped [roadmap item]', tag: 'quality', why: 'Evidence you change your mind when the data says so.' },
    { text: 'Cut [metric] by [%] by [change]', tag: 'impact', why: 'One number, one cause.' },
    { text: 'Wrote the spec for [feature], adopted by [N] teams', tag: 'team', why: 'Cross-team adoption is the honest measure of a good spec.' },
    { text: 'Stopped [initiative] after [evidence], saving [N] engineer-months', tag: 'impact', why: 'Killing work is a rarer, stronger signal than shipping it.' },
  ],
  teaching: [
    { text: 'Taught [subject] to [N] students across [N] classes; [%] passed [exam]', tag: 'impact', why: 'Pass rates and cohort size make teaching measurable.' },
    { text: 'Built [N] labs and [N] assessment items for [course]', tag: 'ownership', why: 'Materials you built outlast one semester.' },
    { text: 'Cut failing grades by [%] after introducing [change]', tag: 'impact', why: 'A before/after on outcomes, not on effort.' },
    { text: 'Mentored [N] students through [project or competition]; [result]', tag: 'team', why: 'Shows attention to individuals, with a result attached.' },
    { text: 'Rewrote the syllabus for [course], now used by [N] cohorts', tag: 'ownership', why: 'Adoption by others is the proof it was good.' },
  ],
  admin: [
    { text: 'Ran [process] for [N] staff, cutting turnaround from [X] to [Y]', tag: 'impact', why: 'Operations work is measured in time saved for other people.' },
    { text: 'Rebuilt [booking or filing] in [tool], removing [N] hours of manual work a month', tag: 'impact', why: 'Automation in a non-technical role stands out.' },
    { text: 'Coordinated [event] for [N] attendees across [N] vendors', tag: 'ownership', why: 'Logistics at scale is real project management.' },
    { text: 'Cut [cost] by [%] by renegotiating [supplier]', tag: 'impact', why: 'Money saved is the clearest possible Outcome.' },
    { text: 'Trained [N] colleagues on [process] and wrote the guide they still use', tag: 'team', why: 'Documentation that outlives the task.' },
  ],
  sales: [
    { text: 'Grew [channel] from [X] to [Y] in [period]', tag: 'impact', why: 'Growth with a timeframe reads as a track record.' },
    { text: 'Closed [N] accounts worth [RM N]', tag: 'impact', why: 'Volume and value, the two numbers a sales lead wants.' },
    { text: 'Ran [N] campaigns; the best returned [X]x on [RM N] spend', tag: 'impact', why: 'Return on spend proves the result was repeatable.' },
    { text: 'Cut cost per lead by [%] by [change]', tag: 'quality', why: 'Efficiency, not just activity.' },
    { text: 'Built the [pipeline or report] the team still runs on', tag: 'ownership', why: 'Infrastructure you left behind.' },
  ],
  support: [
    { text: 'Handled [N] tickets a month at [%] first-contact resolution', tag: 'impact', why: 'Volume and quality in one line.' },
    { text: 'Cut average resolution from [X] to [Y] by [change]', tag: 'impact', why: 'A service metric improving on your watch.' },
    { text: 'Wrote [N] help articles that deflected [N] tickets a month', tag: 'ownership', why: 'Fixes the cause, not just the ticket.' },
    { text: 'Trained [N] new agents on [system]', tag: 'team', why: 'Shows you raise the floor for everyone.' },
  ],
  finance: [
    { text: 'Closed [N] monthly books at [%] accuracy, [N] days ahead of deadline', tag: 'quality', why: 'Accuracy and timeliness are the whole job; quantify both.' },
    { text: 'Found [RM N] in [duplicates or errors] during [audit]', tag: 'impact', why: 'Money recovered is undeniable.' },
    { text: 'Automated [report] in [tool], saving [N] hours a month', tag: 'impact', why: 'Automation is scarce in finance teams and easy to spot.' },
    { text: 'Owned [ledger or process] for [N] entities', tag: 'ownership', why: 'Scope of responsibility, stated plainly.' },
  ],
  starter: [
    { text: 'Built [project] end to end: [what it does], [N] users, [outcome]', tag: 'ownership', why: 'With no job history, a project is the job history.' },
    { text: 'Completed [N]-week [internship] at {org}, delivering [thing]', tag: 'ownership', why: 'Internships count — say what you actually shipped.' },
    { text: 'Learned {skill} in [N] weeks and used it to [outcome]', tag: 'impact', why: 'Self-directed learning with proof beats a list of courses.' },
    { text: 'Led [club or team activity] for [N] people, [result]', tag: 'team', why: 'Campus and community work is legitimate experience.' },
    { text: 'Volunteered with [organisation] on [task], [outcome]', tag: 'team', why: 'Unpaid work still demonstrates reliability.' },
  ],
  generic: [
    { text: 'Took over [process] and ran it for [N] months, cutting [metric] by [%]', tag: 'ownership', why: 'Ownership plus a measured change.' },
    { text: 'Cut [time or cost] by [%] by [change]', tag: 'impact', why: 'The simplest strong bullet: change, cause, size.' },
    { text: 'Trained [N] new [people] on [process]', tag: 'team', why: 'Teaching at work is leadership.' },
    { text: 'Worked with [team] to deliver [thing] for [N] stakeholders', tag: 'team', why: 'Cross-team delivery, with scale.' },
    { text: 'Raised [quality metric] from [X] to [Y]', tag: 'quality', why: 'A before/after on something that matters.' },
    { text: 'Started [initiative] that [outcome]', tag: 'ownership', why: 'Shows you act without being asked.' },
  ],
}

/** Fills the {tokens} a template needs, or leaves a visible slot if the fact is missing. */
function fill(text: string, org: string, skill: string): string {
  return text
    .replace(/\{org\}/g, org.trim() || '[company]')
    .replace(/\{skill\}/g, skill.trim() || '[tool]')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface IdeaOptions {
  title?: string
  org?: string
  skills?: string[]
  tag?: IdeaTag | 'all'
  seed?: number
  limit?: number
  family?: IdeaFamily
}

/**
 * Example bullets for a role. Filtered by tag, rotated by seed so "Shuffle"
 * brings a different set without repeating work the user already added.
 */
export function suggestIdeas(options: IdeaOptions = {}): BulletIdea[] {
  const { title = '', org = '', skills = [], tag = 'all', seed = 0, limit = 8 } = options
  const family = options.family ?? detectFamily(title)
  const skill = skills.find((s) => s.trim()) ?? ''

  const pool: RawIdea[] = [...IDEAS[family]]
  if (family !== 'generic') {
    // One or two universal ideas keep the list from feeling like a template dump.
    pool.push(...IDEAS.generic.slice(0, family === 'starter' ? 2 : 2))
  }

  const seen = new Set<string>()
  const filtered = pool
    .filter((idea) => (tag === 'all' ? true : idea.tag === tag))
    .map((idea) => ({ ...idea, text: fill(idea.text, org, skill) }))
    .filter((idea) => {
      const key = idea.text.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

  if (!filtered.length) return []

  const offset = ((seed % filtered.length) + filtered.length) % filtered.length
  const rotated = [...filtered.slice(offset), ...filtered.slice(0, offset)]

  return rotated.slice(0, limit).map((idea, index) => ({
    ...idea,
    id: `${family}-${offset}-${index}`,
  }))
}

/* ------------------------------------------------------------------ */
/* Build one from four answers                                         */
/* ------------------------------------------------------------------ */

export const VERBS = [
  'Led', 'Built', 'Shipped', 'Cut', 'Automated', 'Owned', 'Launched',
  'Migrated', 'Fixed', 'Grew', 'Ran', 'Designed', 'Taught', 'Managed',
  'Trained', 'Wrote', 'Rebuilt', 'Negotiated', 'Reduced', 'Increased',
] as const

export type ResultKind = 'cut' | 'raise' | 'save' | 'reach' | 'for' | 'none'

export const RESULT_LABEL: Record<ResultKind, string> = {
  cut: 'cut something by…',
  raise: 'raised something to…',
  save: 'saved time or money',
  reach: 'reached N people',
  for: 'delivered it for…',
  none: 'no result yet',
}

export interface BulletDraft {
  verb: string
  what: string
  result: ResultKind
  metric: string
  amount: string
}

/** Plain-language choices for step 2 of the wizard, with a worked example each. */
export interface ResultChoice {
  kind: ResultKind
  label: string
  example: string
  metricLabel: string
  metricPlaceholder: string
  amountLabel: string
  amountPlaceholder: string
}

export const RESULT_CHOICES: ResultChoice[] = [
  {
    kind: 'cut',
    label: 'Made it faster or smaller',
    example: 'cutting report time by 40%',
    metricLabel: 'What got better?',
    metricPlaceholder: 'report time',
    amountLabel: 'By how much?',
    amountPlaceholder: '40%',
  },
  {
    kind: 'raise',
    label: 'Made it better',
    example: 'raising uptime to 99.9%',
    metricLabel: 'What improved?',
    metricPlaceholder: 'uptime',
    amountLabel: 'Now at',
    amountPlaceholder: '99.9%',
  },
  {
    kind: 'save',
    label: 'Saved time or money',
    example: 'saving 6 hours a week',
    metricLabel: 'Per what?',
    metricPlaceholder: 'a week',
    amountLabel: 'How much?',
    amountPlaceholder: '6 hours',
  },
  {
    kind: 'reach',
    label: 'Reached a number of people',
    example: 'reaching 300 students',
    metricLabel: 'Who?',
    metricPlaceholder: 'students',
    amountLabel: 'How many?',
    amountPlaceholder: '300',
  },
  {
    kind: 'for',
    label: 'Delivered it for a group',
    example: 'for 30 staff',
    metricLabel: '',
    metricPlaceholder: '',
    amountLabel: 'Who or how many?',
    amountPlaceholder: '30 staff',
  },
  {
    kind: 'none',
    label: 'No number yet',
    example: 'leave it for later',
    metricLabel: '',
    metricPlaceholder: '',
    amountLabel: '',
    amountPlaceholder: '',
  },
]

/** The five flavours a resume number can take. Used by the metric help panel. */
export const METRIC_KINDS: { label: string; example: string }[] = [
  { label: 'How many', example: '30 lab PCs, 120 tickets, 6 reports' },
  { label: 'How often', example: 'per day, weekly, every month' },
  { label: 'How much faster', example: '20 min → 5 min, 6 hours a week' },
  { label: 'How much better', example: 'error rate 12% → 2%, uptime 99.9%' },
  { label: 'How much money', example: 'RM 12,000 saved, RM 2M budget' },
  { label: 'How many people', example: '25 students, 40 staff, 3 teams' },
]

/** A starting object for the wizard, per role family. */
export const WIZARD_EXAMPLES: Record<IdeaFamily, string> = {
  engineering: 'the billing service',
  data: 'the monthly sales report',
  design: 'the checkout flow',
  product: 'the onboarding flow',
  teaching: 'a 12-week networking course',
  admin: 'lab PCs',
  sales: 'the September campaign',
  support: 'Tier-1 tickets',
  finance: 'the monthly close',
  starter: 'a personal project',
  generic: 'the weekly process',
}

/** Verbs that suit most roles, offered as one-click chips before the free text. */
export const WIZARD_VERBS = [
  'Maintained', 'Built', 'Set up', 'Fixed', 'Led', 'Installed', 'Trained', 'Managed', 'Wrote', 'Cut',
]

const NOUN_OF_VERB: Record<string, string> = {
  maintain: 'maintenance', install: 'installation', configure: 'configuration', manage: 'management',
  migrate: 'migration', train: 'training', test: 'testing', repair: 'repair', upgrade: 'upgrade',
  support: 'support', deploy: 'deployment', develop: 'development', implement: 'implementation',
  deliver: 'delivery', design: 'design', plan: 'planning', report: 'reporting', schedule: 'scheduling',
  document: 'documentation', clean: 'cleaning', audit: 'audit', review: 'review', set: 'setup',
}

/**
 * "Maintained" + "maintenance on lab PCs" would read "Maintained maintenance on…".
 * Drop the noun the verb already implies.
 */
export function stripNounLead(verb: string, what: string): string {
  const head = verb.toLowerCase().split(/\s+/)[0]
  const noun = NOUN_OF_VERB[head] ?? NOUN_OF_VERB[baseOf(verb) ?? '']
  if (!noun) return what
  return what.replace(new RegExp(`^(?:the\\s+)?${noun}s?\\s+(?:on|of|for|in)\\s+`, 'i'), '')
}

const capitalize = (value: string): string => (value ? value[0].toUpperCase() + value.slice(1) : value)

const or = (value: string, fallback: string): string => value.trim() || fallback

/**
 * Assembles "Verb + what + result" into a sentence that stays grammatical:
 *
 *   Led migration of the billing service, cutting invoice errors by 40%
 *   Automated monthly reporting, saving 6 hours a week
 */
export function composeBullet(draft: BulletDraft): string {
  const verb = capitalize(draft.verb.trim())
  const what = stripNounLead(draft.verb.trim(), draft.what.trim())
  if (!what) return ''

  const metric = or(draft.metric, '[metric]')
  const amount = or(draft.amount, draft.result === 'cut' || draft.result === 'raise' ? '[%]' : '[N]')

  let tail = ''
  switch (draft.result) {
    case 'cut':
      tail = `, cutting ${metric} by ${amount}`
      break
    case 'raise':
      tail = `, raising ${metric} to ${amount}`
      break
    case 'save':
      tail = `, saving ${amount} ${or(draft.metric, 'a week')}`
      break
    case 'reach':
      tail = `, reaching ${amount} ${or(draft.metric, 'users')}`
      break
    case 'for':
      tail = ` for ${or(draft.amount, or(draft.metric, '[team]'))}`
      break
    default:
      tail = ''
  }

  return `${verb} ${what}${tail}`.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim()
}

/** Lessons shown next to the wizard, so the guidance is not just a template. */
export const BULLET_RULES = [
  'Open with a past-tense verb — Led, Built, Cut, Owned.',
  'One bullet, one outcome: what changed, and by how much.',
  'Numbers do not have to be big: 3 people, 2 days, 1 report a week all count.',
  'Four to six bullets per role is plenty; the most recent role gets the most.',
]

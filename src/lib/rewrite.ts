/**
 * Plain English in, ATS-shaped bullets out.
 *
 * "I do maintenance on lab pc then upgrade from local user to use active
 * directory" becomes
 *
 *   Maintained lab PCs
 *   Upgraded lab PCs from local user accounts to Active Directory
 *
 * The rules are deliberately boring and inspectable: split the sentence into
 * clauses, find the action verb, conjugate it to the past tense, standardise the
 * product names, then say what a number would look like for that sentence.
 *
 * It never adds a fact. It does not invent a metric, an employer or a technology
 * the user did not type; when the object is missing from a clause it borrows the
 * object of the clause before it, and when it cannot parse a clause it hands the
 * text back untouched in `unparsed` rather than guessing.
 */

import { isActionVerb } from './ats'

/* ------------------------------------------------------------------ */
/*  Result types                                                       */
/* ------------------------------------------------------------------ */

export type RewriteChangeKind = 'pronoun' | 'verb' | 'phrase' | 'term'

export interface RewriteChange {
  kind: RewriteChangeKind
  from: string
  to: string
}

export interface RewriteBullet {
  text: string
  needsMetric: boolean
  /** Plain-language prompt for the number this bullet is missing. */
  metricHint: string
  /** Where a count belongs inside `text`, or null when a count does not fit. */
  metricAt: number | null
  changes: RewriteChange[]
}

export interface RewriteResult {
  bullets: RewriteBullet[]
  /** Clauses the grammar rules could not restructure, returned as typed. */
  unparsed: string[]
}

/* ------------------------------------------------------------------ */
/*  Verbs                                                              */
/* ------------------------------------------------------------------ */

/** Base forms we know how to handle. Anything outside this set is left alone. */
const BASE_VERBS = new Set(
  `accept add adjust administer advise analyse analyze answer apply approve arrange assemble assess assign
  assist audit automate back balance benchmark book brief budget build calculate calibrate check clean coach
  code collect communicate compile complete configure consult contract contribute convert coordinate create
  customise customize cut debug decrease define delegate deliver deploy design develop diagnose direct dispatch
  distribute document draft drive edit educate eliminate enable enforce engineer ensure enter equip escalate
  establish estimate evaluate examine execute expand expedite explain facilitate file finance fix forecast form
  foster gather generate govern grow guide handle head hire host identify implement improve increase inform
  initiate inspect install instruct integrate interview introduce investigate invoice join keep launch lead learn
  liaise lift log maintain make manage map market measure meet mentor migrate mobilise mobilize model modernise
  modernize monitor motivate move negotiate observe obtain operate optimise optimize order organise organize
  oversee pack perform plan prepare present prevent print prioritise prioritize process produce program project
  promote propose protect provide publish purchase qualify quantify quote raise reach receive recommend reconcile
  record recruit reduce refactor refer reinforce release relocate remove render renegotiate reorganise reorganize
  repair replace report request research reserve resolve respond restore restructure review revise save scan
  schedule scope screen secure sell send serve service set share ship simplify simulate solve sort source staff
  standardise standardize start steer stock stop store streamline study submit supervise supply support survey
  teach test track trade train transfer transform translate troubleshoot type uninstall update upgrade upload
  use validate verify visit win work write coach collaborate`
    .split(/\s+/)
    .filter(Boolean),
)

/** base → past. Everything not listed takes the regular -ed rules below. */
const IRREGULAR: Record<string, string> = {
  admit: 'admitted', become: 'became', begin: 'began', bring: 'brought', build: 'built', buy: 'bought',
  choose: 'chose', commit: 'committed', control: 'controlled', cut: 'cut', deal: 'dealt', do: 'did',
  drive: 'drove', feed: 'fed', feel: 'felt', fight: 'fought', find: 'found', get: 'got', give: 'gave',
  grow: 'grew', hear: 'heard', hold: 'held', keep: 'kept', lead: 'led', leave: 'left', lose: 'lost',
  make: 'made', mean: 'meant', meet: 'met', occur: 'occurred', oversee: 'oversaw', pay: 'paid',
  prefer: 'preferred', put: 'put', rebuild: 'rebuilt', refer: 'referred', rewrite: 'rewrote',
  rise: 'rose', run: 'ran', say: 'said', see: 'saw', seek: 'sought', sell: 'sold', send: 'sent',
  set: 'set', show: 'showed', speak: 'spoke', spend: 'spent', split: 'split', stand: 'stood',
  submit: 'submitted', take: 'took', teach: 'taught', tell: 'told', think: 'thought', throw: 'threw',
  troubleshoot: 'troubleshot', understand: 'understood', undertake: 'undertook', wear: 'wore',
  win: 'won', write: 'wrote',
}

/** Short bases that end vowel+consonant but must not double the consonant. */
const NO_DOUBLE = new Set([
  'edit', 'open', 'visit', 'limit', 'offer', 'enter', 'order', 'cover', 'target', 'budget',
  'audit', 'credit', 'benefit', 'focus', 'exit', 'item', 'label', 'level', 'model', 'total',
])

export function regularPast(base: string): string {
  if (base.endsWith('e')) return `${base}d`
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`
  if (
    base.length <= 4 &&
    /[^aeiou][aeiou][bcdfgklmnprstvz]$/.test(base) &&
    !/(.)\1$/.test(base) &&
    !NO_DOUBLE.has(base)
  ) {
    return `${base}${base.slice(-1)}ed`
  }
  return `${base}ed`
}

/** Conjugates the head of a (possibly phrasal) base verb to the past tense. */
export function pastOf(base: string): string {
  const [head, ...tail] = base.trim().split(/\s+/)
  if (!head) return ''
  const past = IRREGULAR[head] ?? regularPast(head)
  return [past, ...tail].join(' ')
}

/** Prefixes that build a new (regular) verb on a known base. */
const PREFIXES = ['re', 'un', 'over', 'under', 'co', 'pre', 'up', 'de', 'mis']

function isKnownBase(candidate: string): boolean {
  if (!candidate) return false
  if (BASE_VERBS.has(candidate) || candidate in IRREGULAR) return true
  return PREFIXES.some(
    (p) =>
      candidate.startsWith(p) &&
      candidate.length > p.length + 2 &&
      (BASE_VERBS.has(candidate.slice(p.length)) || candidate.slice(p.length) in IRREGULAR),
  )
}

/** Any inflection (present, third person, gerund, past) → base form, if known. */
export function baseOf(raw: string): string | null {
  const t = raw.toLowerCase().replace(/[^a-z]/g, '')
  if (!t) return null
  if (BASE_VERBS.has(t)) return t
  if (isKnownBase(t)) return t
  for (const bucket of Object.entries(IRREGULAR)) {
    if (bucket[1] === t) return bucket[0]
  }

  const candidates: string[] = []
  if (t.endsWith('ing') && t.length >= 5) {
    const stem = t.slice(0, -3)
    candidates.push(stem, `${stem}e`)
    if (stem.length > 3 && /(.)\1$/.test(stem)) candidates.push(stem.slice(0, -1))
  }
  if (t.endsWith('ies') && t.length >= 5) candidates.push(`${t.slice(0, -3)}y`)
  if (t.endsWith('es') && t.length >= 4) candidates.push(`${t.slice(0, -2)}e`, t.slice(0, -2))
  if (t.endsWith('s') && t.length >= 3) candidates.push(t.slice(0, -1))
  if (t.endsWith('ied') && t.length >= 5) candidates.push(`${t.slice(0, -3)}y`)
  if (t.endsWith('ed') && t.length >= 4) {
    const stem = t.slice(0, -2)
    candidates.push(stem, `${stem}e`)
    if (stem.length > 3 && /(.)\1$/.test(stem)) candidates.push(stem.slice(0, -1))
  }

  return candidates.find(isKnownBase) ?? null
}

/** Past-tense form of any token we recognise, or null. */
export function pastVerbOf(token: string): string | null {
  const base = baseOf(token)
  if (base) return pastOf(base)
  // A past tense we don't have in the table is still a usable opener.
  const t = token.toLowerCase().replace(/[^a-z]/g, '')
  if (t.length >= 4 && t.endsWith('ed')) return t
  return null
}

/* ------------------------------------------------------------------ */
/*  Vocabulary                                                         */
/* ------------------------------------------------------------------ */

const escapeRe = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Duty noun → the verb that does it. */
const NOUN_VERB: Record<string, { verb: string; object?: string }> = {
  maintenance: { verb: 'maintain' },
  repair: { verb: 'repair' },
  repairs: { verb: 'repair' },
  upgrade: { verb: 'upgrade' },
  upgrades: { verb: 'upgrade' },
  installation: { verb: 'install' },
  installations: { verb: 'install' },
  setup: { verb: 'set up' },
  configuration: { verb: 'configure' },
  support: { verb: 'support' },
  troubleshooting: { verb: 'troubleshoot' },
  testing: { verb: 'test' },
  backup: { verb: 'back up' },
  backups: { verb: 'back up' },
  reporting: { verb: 'report' },
  filing: { verb: 'file' },
  scheduling: { verb: 'schedule' },
  training: { verb: 'train' },
  documentation: { verb: 'document' },
  'data entry': { verb: 'enter', object: 'data' },
  'quality checks': { verb: 'check' },
  'stock checks': { verb: 'check' },
  cleaning: { verb: 'clean' },
  procurement: { verb: 'procure' },
}

const NOUN_RE = new RegExp(
  `^(?:the\\s+)?(${Object.keys(NOUN_VERB)
    .sort((a, b) => b.length - a.length)
    .map(escapeRe)
    .join('|')})\\b(?:\\s+(on|of|for|in|to)\\s+(.+))?$`,
  'i',
)

/** Verbs that read naturally with a count straight after them. */
const COUNT_HEADS = new Set(
  `maintain repair install configure upgrade migrate deploy test audit check document clean back set update
  replace inspect train teach support manage lead mentor supervise coordinate organise organize process record
  enter file scan print log track review verify order stock deliver dispatch sort pack serve handle resolve fix
  troubleshoot equip provision onboard move transfer convert overhaul service calibrate write run present
  publish produce create build design schedule book arrange plan assess evaluate close answer call visit sell
  invoice reconcile`
    .split(/\s+/)
    .filter(Boolean),
)

/** Terms that are verbs of movement, so "from A to B" can borrow the object. */
const TRANSFER_HEADS = new Set(
  'upgrade migrate move transfer convert deploy install roll shift'.split(/\s+/),
)

/** Canonical product and platform names, longest first. */
const TECH_TERMS = [
  'Azure Active Directory', 'Active Directory', 'Group Policy', 'Microsoft 365', 'Office 365',
  'Windows Server', 'Windows 11', 'Windows 10', 'SQL Server', 'Google Workspace', 'Microsoft Teams',
  'ServiceNow', 'SharePoint', 'OneDrive', 'PowerShell', 'BitLocker', 'TCP/IP', 'VMware', 'Hyper-V',
  'PostgreSQL', 'MySQL', 'DHCP', 'VPN', 'DNS', 'LAN', 'WAN', 'Wi-Fi', 'AWS', 'GCP', 'Azure', 'Ubuntu',
  'Linux', 'GitHub', 'GitLab', 'Docker', 'Kubernetes', 'Jira', 'QuickBooks', 'AutoCAD', 'Photoshop',
  'Figma', 'Canva', 'Excel', 'Outlook', 'PowerPoint', 'Python', 'JavaScript', 'Java',
]

/** Everyday IT phrasing that reads better in a resume. */
const PHRASE_TERMS: { re: RegExp; to: string; change: RewriteChange }[] = [
  { re: /\blab\s*pcs?\b/gi, to: 'lab PCs', change: { kind: 'term', from: 'lab pc', to: 'lab PCs' } },
  {
    re: /\blocal\s+users?(?!\s+accounts)\b/gi,
    to: 'local user accounts',
    change: { kind: 'term', from: 'local user', to: 'local user accounts' },
  },
  {
    re: /(^|\s)(to|from)\s+(?:use|using|utilise|utilize|utilising|utilizing|adopt|adopting)\s+/gi,
    to: '$1$2 ',
    change: { kind: 'phrase', from: 'to use', to: 'to' },
  },
]

const TERM_RES = [...TECH_TERMS]
  .sort((a, b) => b.length - a.length)
  .map((term) => ({
    term,
    re: new RegExp(`\\b${escapeRe(term).replace(/\s+/g, '\\s+')}\\b`, 'gi'),
  }))

const WEAK_PHRASES: { re: RegExp; change: string }[] = [
  { re: /^(?:was|were|am|is|been)\s+responsible\s+for\s+/i, change: 'responsible for' },
  { re: /^responsible\s+for\s+/i, change: 'responsible for' },
  { re: /^(?:was|were)\s+in\s+charge\s+of\s+/i, change: 'in charge of' },
  { re: /^in\s+charge\s+of\s+/i, change: 'in charge of' },
  { re: /^(?:was|were)\s+tasked\s+with\s+/i, change: 'tasked with' },
  { re: /^tasked\s+with\s+/i, change: 'tasked with' },
  { re: /^duties\s+included\s+/i, change: 'duties included' },
  { re: /^duties:\s*/i, change: 'duties:' },
  { re: /^(?:participated|participating|participate)\s+in\s+/i, change: 'participated in' },
  { re: /^(?:was|were)\s+involved\s+in\s+/i, change: 'involved in' },
  { re: /^involved\s+in\s+/i, change: 'involved in' },
]

/** Duty phrases that map onto a better verb rather than a bare strip. */
const VERB_PHRASES: { re: RegExp; verb: string; change: string }[] = [
  { re: /^(?:worked|working|work)\s+on\s+/i, verb: 'contribute to', change: 'worked on' },
  { re: /^(?:worked|working|work)\s+with\s+/i, verb: 'collaborate with', change: 'worked with' },
  { re: /^(?:helped|helping|help|assisted|assisting|assist)(?:\s+(?:to|with))?\s+/i, verb: 'support', change: 'helped with' },
  { re: /^(?:took|taking|take)\s+care\s+of\s+/i, verb: 'manage', change: 'took care of' },
  { re: /^(?:looked|looking|look)\s+after\s+/i, verb: 'maintain', change: 'looked after' },
  { re: /^(?:set|setting)\s+up\s+/i, verb: 'set up', change: 'set up' },
]

/* ------------------------------------------------------------------ */
/*  Text helpers                                                       */
/* ------------------------------------------------------------------ */

const cap = (value: string): string => (value ? value[0].toUpperCase() + value.slice(1) : value)

const NUMBER_RE = /\d|%|\bRM\s?\d|\$|€|£/

function tidy(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/,\s*,/g, ',')
    .trim()
    .replace(/[.;,]+$/, '')
}

function stripPronoun(text: string, changes: RewriteChange[]): string {
  const m = /^(i|we|he|she|they)\b(?:'ve|'m|'re|'d)?\s+/i.exec(text)
  if (!m) return text
  changes.push({ kind: 'pronoun', from: m[1], to: 'dropped' })
  return text.slice(m[0].length)
}

/** Standardises product names and IT phrasing, recording what it changed. */
function canonicalise(text: string, changes: RewriteChange[]): string {
  let out = text
  for (const { term, re } of TERM_RES) {
    out = out.replace(re, (match) => {
      if (match !== term) changes.push({ kind: 'term', from: match, to: term })
      return term
    })
  }
  for (const { re, to, change } of PHRASE_TERMS) {
    const next = out.replace(re, to)
    if (next !== out) {
      changes.push(change)
      out = next
    }
  }
  return tidy(out)
}

/** Splits a pasted paragraph into one clause per action. */
export function splitClauses(input: string): string[] {
  const parts = input.split(
    /(?:[;\n]|\.\s+|\s+then\s+|\s+after\s+that\s+|\s+afterwards?\s+|\s+also\s+|\s+plus\s+|\s*,\s*(?:and\s+)?(?=(?:i|we)\s))/gi,
  )

  const out: string[] = []
  for (const part of parts) {
    // "troubleshot X and configure Y" is two actions; "lab PCs and printers" is one.
    const pieces = part.split(/\s+and\s+/i)
    let current = pieces[0] ?? ''
    for (const next of pieces.slice(1)) {
      const first = /^([a-z][a-z'-]*)/i.exec(next.trim())?.[1] ?? ''
      const isAction = Boolean(baseOf(first)) || /^[a-z]{4,}ed$/i.test(first)
      if (isAction && current.trim()) {
        out.push(current.trim())
        current = next
      } else {
        current = `${current} and ${next}`
      }
    }
    out.push(current.trim())
  }
  return out.filter((part) => part && !/^(?:i|we|he|she|they|and|also|then|next)$/i.test(part.trim()))
}

/* ------------------------------------------------------------------ */
/*  One clause                                                         */
/* ------------------------------------------------------------------ */

interface ParsedClause {
  verb: string
  rest: string
  changes: RewriteChange[]
}

function parseClause(raw: string, carried: string | null): ParsedClause | null {
  const changes: RewriteChange[] = []
  let text = raw.trim().replace(/^[\s,;:.–—-]+/, '').replace(/[.;,]+$/, '')
  text = text.replace(/^(?:and|then|also|plus|next)\s+/i, '')
  text = stripPronoun(text, changes)
  if (!text) return null

  for (const rule of VERB_PHRASES) {
    const m = rule.re.exec(text)
    if (!m) continue
    const rest = text.slice(m[0].length).trim()
    if (!rest) continue
    changes.push({ kind: 'phrase', from: tidy(m[0]), to: cap(pastOf(rule.verb)) })
    return { verb: cap(pastOf(rule.verb)), rest, changes }
  }

  for (const rule of WEAK_PHRASES) {
    const m = rule.re.exec(text)
    if (!m) continue
    changes.push({ kind: 'phrase', from: tidy(m[0]), to: 'dropped' })
    text = text.slice(m[0].length).trim()
    break
  }

  // "do/perform maintenance on X" — the action is hiding inside a noun.
  const filler = /^(?:do|does|did|doing|perform|performs|performed|performing|carry|carried|carrying|handle|handled|handling)\s+(?:the\s+|some\s+)?/i
  const filled = filler.exec(text)
  const nounText = filled ? text.slice(filled[0].length) : text
  const noun = NOUN_RE.exec(nounText)
  if (noun) {
    const key = noun[1].toLowerCase()
    const entry = NOUN_VERB[key]
    const tail = noun[3]?.trim() ?? ''
    const prep = noun[2]?.toLowerCase() ?? ''
    const object = entry.object
      ? tail
        ? `${entry.object} ${prep} ${tail}`
        : entry.object
      : tail
    if (object) {
      const verb = cap(pastOf(entry.verb))
      changes.push({ kind: 'verb', from: filled ? tidy(`${filled[0]}${key}`) : key, to: verb })
      return { verb, rest: object, changes }
    }
  }

  const head = /^([a-z][a-z'-]*)/i.exec(text)
  if (!head) return null
  const past = pastVerbOf(head[1])
  if (!past) return null

  let verb = cap(past)
  let rest = text.slice(head[0].length).trim()
  const base = baseOf(head[1])
  if (verb.toLowerCase() !== head[1].toLowerCase()) {
    changes.push({ kind: 'verb', from: head[1], to: verb })
  }

  // "upgrade from local user to active directory" — the thing being upgraded is
  // in the previous clause. Borrow it instead of leaving a dangling sentence.
  if (rest && /^(from|to|into|onto)\b/i.test(rest) && carried) {
    const transferable = base ? TRANSFER_HEADS.has(base) : false
    if (transferable) {
      rest = `${carried} ${rest}`
      changes.push({ kind: 'phrase', from: 'borrowed', to: carried })
    }
  }

  return { verb, rest, changes }
}

/* ------------------------------------------------------------------ */
/*  Metric prompt                                                      */
/* ------------------------------------------------------------------ */

/** Mass nouns — and product names that look plural but never take a count. */
const MASS_NOUNS = new Set([
  'data', 'software', 'information', 'feedback', 'equipment', 'furniture', 'luggage', 'mail',
  'email', 'paperwork', 'content', 'research', 'documentation', 'training', 'support', 'access',
  'advice', 'knowledge', 'work', 'experience', 'money', 'time', 'hardware', 'inventory', 'windows',
])

const NON_COUNT_HEADS = new Set([
  'cut', 'reduce', 'lower', 'improve', 'increase', 'raise', 'save', 'automate', 'streamline',
  'accelerate', 'grow', 'contribute', 'collaborate', 'communicate', 'ensure', 'facilitate',
])

const PEOPLE_HEADS = new Set([
  'train', 'teach', 'mentor', 'support', 'manage', 'lead', 'supervise', 'coordinate', 'coach',
  'hire', 'interview', 'onboard', 'recruit', 'assist',
])

function shortObject(rest: string): string {
  const object = rest
    .split(/\s+(?:from|to|for|with|in|on|at|by|using|across|during|within)\s+/i)[0]
    .split(/\s+(?:and|or)\s+/i)[0]
  return object
    .replace(/^(?:the|a|an|all|our|their)\s+/i, '')
    .split(/\s+/)
    .slice(0, 4)
    .join(' ')
    .replace(/[,.;:]+$/, '')
}

function firstWord(rest: string): string {
  return (rest.trim().split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z]/g, '')
}

/** True when a count can sit between the verb and the object without garbling it. */
function countFits(head: string, rest: string): boolean {
  if (!rest) return false
  if (/^(from|to|into|onto|with|in|on|at|by|using|across|during|within|for)\b/i.test(rest)) return false
  if (/^(the|a|an|all|our|their|his|her|its|this|that)\b/i.test(rest)) return false
  if (/^[A-Z]{2,}/.test(rest.trim())) return false
  const word = firstWord(rest)
  if (MASS_NOUNS.has(word)) return false
  if (NON_COUNT_HEADS.has(head)) return false
  if (word.endsWith('s') && !word.endsWith('ss')) return true
  return COUNT_HEADS.has(head)
}

const HINT_OVERRIDES: Record<string, string> = {
  enter: 'How many records or entries? e.g. 120',
  file: 'How many records? e.g. 120',
  document: 'How many pages or processes? e.g. 12',
  report: 'How many reports? e.g. 8',
  audit: 'How many accounts or items? e.g. 120',
  configure: 'How many devices, or how much time? e.g. 30 PCs, 6 hours a week',
  install: 'How many PCs, or how much time? e.g. 30 PCs, 6 hours a week',
  manage: 'How many people? e.g. 5 staff',
}

function metricHintFor(verb: string, rest: string): string {
  const head = baseOf(verb.split(/\s+/)[0]) ?? verb.toLowerCase().split(/\s+/)[0]
  if (HINT_OVERRIDES[head] && !countFits(head, rest)) return HINT_OVERRIDES[head]
  if (PEOPLE_HEADS.has(head)) return 'How many people? e.g. 25 staff'
  if (NON_COUNT_HEADS.has(head)) return 'How much did it change? e.g. 40%, or 6 hours a week'
  if (countFits(head, rest)) {
    const object = shortObject(rest)
    if (object) return `How many ${object}? e.g. 12`
  }
  return 'How many devices or people, or how much time? e.g. 30 PCs, 6 hours a week'
}

/* ------------------------------------------------------------------ */
/*  Public entry point                                                 */
/* ------------------------------------------------------------------ */

/**
 * Rewrites a sentence (or a paragraph) into one ATS-shaped bullet per action.
 * Output order follows the input; nothing is invented beyond grammar.
 */
export function rewriteBullets(input: string): RewriteResult {
  const bullets: RewriteBullet[] = []
  const unparsed: string[] = []
  const seen = new Set<string>()
  let carried: string | null = null

  for (const clause of splitClauses(input).slice(0, 8)) {
    const parsed = parseClause(clause, carried)
    if (!parsed) {
      const cleaned = tidy(clause)
      if (cleaned) unparsed.push(cleaned)
      continue
    }

    let rest = canonicalise(parsed.rest, parsed.changes)
    let text = tidy(`${parsed.verb} ${rest}`)
    if (!text || !isActionVerb(text.split(/\s+/)[0])) {
      unparsed.push(tidy(clause))
      continue
    }
    text = cap(text)

    const key = text.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)

    if (!parsed.rest) rest = ''
    carried = rest ? shortObject(rest) : carried

    const needsMetric = !NUMBER_RE.test(text)
    const head = baseOf(parsed.verb.split(/\s+/)[0]) ?? parsed.verb.toLowerCase().split(/\s+/)[0]
    const metricAt = countFits(head, rest) ? Math.min(text.length, parsed.verb.length + 1) : null

    bullets.push({
      text,
      needsMetric,
      metricHint: needsMetric ? metricHintFor(parsed.verb, rest) : '',
      metricAt: needsMetric ? metricAt : null,
      changes: parsed.changes.filter((c, i, all) => all.findIndex((x) => x.kind === c.kind && x.from === c.from) === i),
    })
  }

  return { bullets, unparsed }
}

/** Drops a count into the slot the rewriter picked, e.g. "Maintained 30 lab PCs". */
export function insertMetric(bullet: RewriteBullet, amount: string): string {
  const value = amount.trim()
  if (!value) return bullet.text
  if (bullet.metricAt == null) return `${bullet.text} (${value})`
  return tidy(`${bullet.text.slice(0, bullet.metricAt)} ${value} ${bullet.text.slice(bullet.metricAt)}`)
}

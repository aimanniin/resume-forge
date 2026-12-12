import { isActionVerb } from './ats'

export type SignalTone = 'good' | 'warn' | 'bad' | 'tip'

export interface BulletSignal {
  id: string
  tone: SignalTone
  label: string
  tip: string
}

const WEAK = [
  'responsible for', 'duties included', 'duties:', 'worked on', 'worked with',
  'helped', 'assisted', 'participated in', 'involved in', 'in charge of',
  'was tasked with', 'tasked with', 'exposure to', 'familiar with',
]

const PRONOUNS = /\b(i|me|my|mine|myself|we|our|ours)\b/i
const NUMBER = /\d|%|\$|RM|USD|€|£/

const GERUND_MAP: Record<string, string> = {
  building: 'built', leading: 'led', running: 'ran', writing: 'wrote', making: 'made',
  taking: 'took', giving: 'gave', holding: 'held', keeping: 'kept', bringing: 'brought',
  teaching: 'taught', winning: 'won', overseeing: 'oversaw', driving: 'drove',
  managing: 'managed', creating: 'created', developing: 'developed', designing: 'designed',
  implementing: 'implemented', delivering: 'delivered', supporting: 'supported',
  coordinating: 'coordinated', analysing: 'analysed', analyzing: 'analyzed',
  automating: 'automated', mentoring: 'mentored', owning: 'owned', launching: 'launched',
  migrating: 'migrated', reducing: 'reduced', improving: 'improved', increasing: 'increased',
  establishing: 'established', maintaining: 'maintained', planning: 'planned',
  testing: 'tested', deploying: 'deployed', scaling: 'scaled', training: 'trained',
  recruiting: 'recruited', negotiating: 'negotiated', presenting: 'presented',
  reporting: 'reported', selling: 'sold', growing: 'grew', cutting: 'cut',
  speeding: 'sped', fixing: 'fixed', resolving: 'resolved', reviewing: 'reviewed',
  auditing: 'audited', budgeting: 'budgeted', forecasting: 'forecast',
  collaborating: 'collaborated', partnering: 'partnered', supporting_doc: 'supported',
}

export function pastTense(word: string): string | null {
  const w = word.toLowerCase()
  if (GERUND_MAP[w]) return GERUND_MAP[w]
  if (!w.endsWith('ing') || w.length < 5) return null
  let base = w.slice(0, -3)
  if (/([b-df-hj-np-tv-z])\1$/.test(base)) return base + 'ed'
  if (base.endsWith('e')) return base + 'd'
  if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + 'ied'
  return base + 'ed'
}

const capitalize = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s)

/**
 * Suggests a stronger rewrite for duty-style bullets.
 * Returns null when the bullet is already fine or the rewrite would be guesswork.
 */
export function suggestRewrite(text: string): string | null {
  const cleaned = text.trim()
  if (!cleaned) return null
  let rest = cleaned

  const lower = cleaned.toLowerCase()
  const match = WEAK.find((w) => lower.startsWith(w))
  if (match) {
    rest = cleaned.slice(match.length).replace(/^[\s:,-]+/, '')
  }
  if (!rest || rest === cleaned) {
    // Already starts with a verb? Nothing to suggest.
    const first = cleaned.split(/\s+/)[0]
    if (isActionVerb(first)) return null
    return null
  }

  const words = rest.split(/\s+/)
  const firstWord = words[0].toLowerCase().replace(/[^a-z]/g, '')
  const past = pastTense(firstWord)
  if (past) {
    words[0] = past
    rest = words.join(' ')
  } else if (/^[a-z]+(ed|ted|led|red|sed)$/.test(firstWord)) {
    // already past tense
  } else {
    return null
  }

  const rewritten = capitalize(rest).replace(/\.$/, '').trim()
  if (!rewritten || rewritten.toLowerCase() === cleaned.toLowerCase()) return null
  return rewritten
}

export function analyseBullet(text: string): BulletSignal[] {
  const value = text.trim()
  if (!value) return []
  const signals: BulletSignal[] = []
  const lower = value.toLowerCase()

  const first = value.split(/\s+/)[0] ?? ''
  const weak = WEAK.find((w) => lower.startsWith(w))
  if (weak) {
    signals.push({ id: 'weak', tone: 'bad', label: 'Weak opener', tip: `"${weak}" describes a duty. Start with a verb and lead with the outcome.` })
  } else if (first && !isActionVerb(first)) {
    signals.push({ id: 'verb', tone: 'warn', label: 'No action verb', tip: 'Open with a strong past-tense verb: Led, Built, Cut, Automated, Owned.' })
  }

  if (!NUMBER.test(value)) {
    signals.push({ id: 'metric', tone: 'warn', label: 'No metric', tip: 'Add scale or a delta: users, revenue, %, hours saved, error rate.' })
  }
  if (PRONOUNS.test(value)) {
    signals.push({ id: 'pronoun', tone: 'bad', label: 'First person', tip: 'Drop "I", "my", "we" — resumes use implied first person.' })
  }
  if (value.length > 260) {
    signals.push({ id: 'long', tone: 'warn', label: `${value.length} chars`, tip: 'Over ~200 characters a bullet stops scanning. Split it or cut the setup.' })
  }
  if (value.length > 0 && value.length < 45) {
    signals.push({ id: 'thin', tone: 'tip', label: 'Thin', tip: 'Short bullets read as a task. Add the outcome or the scale.' })
  }
  if (/^[a-z]/.test(value)) {
    signals.push({ id: 'case', tone: 'tip', label: 'Capitalise', tip: 'Bullets should start with a capital letter.' })
  }
  if (value.endsWith('.')) {
    signals.push({ id: 'period', tone: 'tip', label: 'Trailing period', tip: 'Optional — just keep it consistent across every bullet.' })
  }
  return signals
}

/** Splits a pasted blob into clean bullets (newlines, bullets, or "•"). */
export function splitBullets(raw: string): string[] {
  return raw
    .split(/\r?\n|(?:^|\s)[•▪◦]\s*/g)
    .map((s) => s.replace(/^[\s\-–—*]+/, '').trim())
    .filter(Boolean)
}

/** Converts a "3/2021" or "03-2021" entry to the stored "2021-03" form. */
export function normaliseDateInput(raw: string): string {
  const v = raw.trim()
  const slash = /^(\d{1,2})[/.-](\d{4})$/.exec(v)
  if (slash) {
    const m = Number(slash[1])
    if (m >= 1 && m <= 12) return `${slash[2]}-${String(m).padStart(2, '0')}`
  }
  const rev = /^(\d{4})[/.-](\d{1,2})$/.exec(v)
  if (rev) {
    const m = Number(rev[2])
    if (m >= 1 && m <= 12) return `${rev[1]}-${String(m).padStart(2, '0')}`
  }
  const monthName = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{4})$/i.exec(v)
  if (monthName) {
    const idx = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(monthName[1].toLowerCase())
    return `${monthName[2]}-${String(idx + 1).padStart(2, '0')}`
  }
  return v
}

/**
 * Malaysian résumé conventions.
 *
 * Malaysia has no national ATS specification — the parsers in use are the
 * commercial ones behind JobStreet (SEEK), MYFutureJobs/PENJANA and LinkedIn,
 * and they behave the same as anywhere else. What *is* Malaysian is the set of
 * conventions recruiters and career centres expect to find, and the ones they
 * tell candidates to leave out. This module encodes both so the scorer can be
 * honest about them.
 *
 * Sources (all public, checked 2026-12):
 *  - JobStreet Malaysia / Hiredly / MYFutureJobs application practice
 *  - University career-centre guidance (UM, Monash Malaysia) on photo, IC,
 *    CGPA and languages
 *  - Personal Data Protection Act 2010 (Act 709) on IC number, race, religion,
 *    marital status and health
 *  - MQF / Malaysian Qualifications Register naming for SPM, STPM, Diploma,
 *    Bachelor (Hons), Master
 */

export type Region = 'MY' | 'GLOBAL'

/**
 * Markers that identify a résumé written for the Malaysian market. Used only
 * when the candidate has not chosen a region explicitly.
 */
const MY_MARKERS = /\b(malaysia|malaysian|kuala lumpur|selangor|penang|pulau pinang|johor|perak|sabah|sarawak|melaka|negeri sembilan|pahang|kedah|kelantan|terengganu|perlis|labuan|putrajaya|spm|stpm|cgpa|universiti|mykad)\b|\+60/i

export function detectRegion(text: string): Region {
  return MY_MARKERS.test(text) ? 'MY' : 'GLOBAL'
}

/** States and federal territories — the location field must name one in MY mode. */
export const MY_STATES = [
  'johor', 'kedah', 'kelantan', 'melaka', 'malacca', 'negeri sembilan', 'pahang',
  'perak', 'perlis', 'penang', 'pulau pinang', 'sabah', 'sarawak', 'selangor',
  'terengganu', 'kuala lumpur', 'labuan', 'putrajaya',
] as const

/** Federal territories are also written as "Wilayah Persekutuan". */
const WP_RE = /wilayah persekutuan/i

export interface PhoneCheck {
  ok: boolean
  /** What the number looks like once digits are extracted. */
  national: string
  why: string
}

/**
 * Malaysian numbers: mobile 01X-XXXXXXX (10 digits) or 011-XXXXXXXX (11),
 * fixed line 0X-XXXXXXX / 0X-XXXXXXXX (9–10). With country code, the leading 0
 * is dropped: +60 12 345 6789 → 60123456789.
 */
export function checkMalaysianPhone(phone: string): PhoneCheck {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return { ok: false, national: '', why: 'No phone number.' }

  if (digits.startsWith('60')) {
    const rest = digits.slice(2)
    // 60 + 1X XXXXXXX (9) / 1XX XXXXXXXX (10) / X XXXXXXX (8–9)
    if (/^1\d{8,9}$/.test(rest) || /^[3-9]\d{7,8}$/.test(rest)) {
      return { ok: true, national: '0' + rest, why: 'International +60 format.' }
    }
    return {
      ok: false,
      national: rest,
      why: 'Starts with +60 but the length is wrong — a Malaysian mobile is +60 12 345 6789.',
    }
  }

  if (/^0(1\d{8,9}|[3-9]\d{7,8})$/.test(digits)) {
    return {
      ok: true,
      national: digits,
      why: 'Local 0X format. Adding +60 makes it usable from outside Malaysia.',
    }
  }

  return {
    ok: false,
    national: digits,
    why: `"${phone.trim()}" is not a Malaysian number. Use +60 12-345 6789 (mobile) or 03-1234 5678 (fixed line).`,
  }
}

export interface LocationCheck {
  hasMalaysia: boolean
  state: string | null
  postcode: string | null
  ok: boolean
}

export function checkMalaysianLocation(location: string): LocationCheck {
  const low = location.toLowerCase()
  const state = MY_STATES.find((s) => new RegExp(`\\b${s}\\b`).test(low)) ?? null
  const hasMalaysia = /\bmalaysia\b/i.test(location)
  const wp = WP_RE.test(location)
  // A 5-digit postcode (00000–99999), not a year and not a phone fragment.
  const postcode = (location.match(/\b(0[1-9]\d{3}|[1-9]\d{4})\b/) ?? [])[0] ?? null
  return {
    hasMalaysia,
    state: state ? titleCase(state) : wp ? 'Wilayah Persekutuan' : null,
    postcode,
    ok: Boolean(state || wp || hasMalaysia),
  }
}

/** Malaysian qualification vocabulary, in ascending MQF order. */
export interface Qualification {
  label: string
  rank: number
  re: RegExp
}

export const MY_QUALIFICATIONS: Qualification[] = [
  { label: 'SPM', rank: 1, re: /\b(spm|sijil pelajaran malaysia|o[- ]level)\b/i },
  { label: 'STPM', rank: 2, re: /\b(stpm|sijil tinggi persekolahan malaysia|a[- ]level)\b/i },
  { label: 'STAM', rank: 2, re: /\b(stam|sijil tinggi agama malaysia)\b/i },
  { label: 'Foundation / Matriculation', rank: 3, re: /\b(foundation|asasi|matriculation|matrikulasi|pre[- ]u)\b/i },
  { label: 'Certificate', rank: 3, re: /\b(sijil kemahiran|skm|certificate iii|vocational certificate)\b/i },
  { label: 'Diploma', rank: 4, re: /\b(diploma|advanced diploma)\b/i },
  { label: 'Bachelor', rank: 5, re: /\b(bachelor|bacelor|degree|sarjana muda|b\.?\s?(sc|eng|it|a|acc|comm)\b)/i },
  { label: 'Master', rank: 6, re: /\b(master'?s?|sarjana|mba|msc|m\.?\s?sc)\b/i },
  { label: 'Doctorate', rank: 7, re: /\b(ph\.?\s?d|doctorate|doktor falsafah)\b/i },
]

export function findQualification(text: string): Qualification | null {
  let best: Qualification | null = null
  for (const q of MY_QUALIFICATIONS) {
    if (q.re.test(text) && (!best || q.rank > best.rank)) best = q
  }
  return best
}

/** CGPA / GPA as Malaysians write it: 3.52, 3.52/4.00, CGPA 3.5. */
export const CGPA_RE = /\b(?:cgpa|gpa)\s*[:=]?\s*([0-4](?:\.\d{1,2})?)\s*(?:\/\s*4(?:\.00?)?)?/i

export function findCgpa(text: string): number | null {
  const m = text.match(CGPA_RE)
  if (!m) return null
  const value = Number(m[1])
  return Number.isFinite(value) && value > 0 && value <= 4 ? value : null
}

/** MyKad: 990101-14-5678 or 990101145678 (12 digits, birth date + state code). */
export const IC_RE = /\b\d{6}[- ]?\d{2}[- ]?\d{4}\b/

/** Lines Malaysians are advised to leave off the résumé (PDPA 2010 s.4). */
export const PRIVATE_FIELDS: Array<{ re: RegExp; label: string }> = [
  { re: /\b(marital status|married|berkahwin)\b/i, label: 'marital status' },
  { re: /\b(religion|agama)\b/i, label: 'religion' },
  { re: /\b(race|ethnicity|bangsa)\b/i, label: 'race' },
  { re: /\b(date of birth|d\.?o\.?b\.?|born in|umur|age\s*[:=]\s*\d{2})\b/i, label: 'date of birth' },
]

/** US spellings that read as import errors in Malaysian English. */
export const US_SPELLINGS: Array<[RegExp, string]> = [
  [/\borganiz(e|ed|ing|ation)\b/gi, 'organise'],
  [/\banalyz(e|ed|ing)\b/gi, 'analyse'],
  [/\boptimiz(e|ed|ing|ation)\b/gi, 'optimise'],
  [/\bstandardiz(e|ed|ing)\b/gi, 'standardise'],
  [/\bprioritiz(e|ed|ing)\b/gi, 'prioritise'],
  [/\bcenter\b/gi, 'centre'],
  [/\bcolor\b/gi, 'colour'],
  [/\bbehavior\b/gi, 'behaviour'],
  [/\bfulfill\b/gi, 'fulfil'],
  [/\benroll\b/gi, 'enrol'],
  [/\btraveled\b/gi, 'travelled'],
  [/\bcanceled\b/gi, 'cancelled'],
]

const BM_RE = /\b(bahasa melayu|bahasa malaysia|malay|bm)\b/i
const EN_RE = /\benglish\b/i

export interface LanguagesCheck {
  hasSection: boolean
  hasMalay: boolean
  hasEnglish: boolean
  count: number
}

export function checkLanguages(text: string): LanguagesCheck {
  return {
    hasSection: Boolean(text.trim()),
    hasMalay: BM_RE.test(text),
    hasEnglish: EN_RE.test(text),
    count: text ? text.split(/[,;·|]/).filter((s) => s.trim()).length : 0,
  }
}

/** "Malaysian citizen", "PR", "Employment Pass" — Malaysian ads often ask. */
export const WORK_STATUS_RE = /\b(malaysian citizen|citizen|permanent resident|\bpr\b|employment pass|work pass|work permit|visa|pass holder)\b/i

export function titleCase(s: string): string {
  return s.replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

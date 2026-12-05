/**
 * Self-test for the ATS engine.
 * Run: npm run selftest
 *
 * These assertions are deliberately about direction and detection, not exact
 * scores — the weights can be tuned, but a bad resume must never outscore a
 * good one, and every listed check must actually fire.
 */
import { analyseResume } from '../src/lib/ats'
import { sampleResume, SAMPLE_JD } from '../src/lib/defaults'
import { analyseKeywords, extractKeywords } from '../src/lib/keywords'
import { simulateParse } from '../src/lib/text'
import { analyseBullet, suggestRewrite, normaliseDateInput } from '../src/lib/coach'
import type { Entry, Resume } from '../src/types'

let failures = 0
let checks = 0

function check(name: string, cond: boolean, detail = '') {
  checks++
  if (cond) {
    console.log(`  ok   ${name}`)
  } else {
    failures++
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

function section(resume: Resume, kind: string) {
  return resume.sections.find((s) => s.kind === kind)!
}

const base = sampleResume()
const good = analyseResume(base)
const goodWithJd: Resume = { ...base, target: { ...base.target, jobDescription: SAMPLE_JD, role: 'Senior Frontend Engineer' } }
const goodJd = analyseResume(goodWithJd)

console.log('\n[1] Well-written sample resume')
console.log(`  score=${good.score} grade=${good.grade} issues=${good.issues.length}`)
check('scores at least 80', good.score >= 80, `got ${good.score}`)
check('no critical issues', good.issues.every((i) => i.severity !== 'critical'), JSON.stringify(good.issues.filter((i) => i.severity === 'critical').map((i) => i.title)))
check('detects >= 2 roles', good.stats.roles >= 2, `got ${good.stats.roles}`)
check('detects years of experience', good.stats.yearsExperience >= 5, `got ${good.stats.yearsExperience}`)
check('estimates 1-2 pages', good.stats.pages >= 1 && good.stats.pages <= 2.2, `got ${good.stats.pages}`)

console.log('\n[2] Same resume with a job description')
console.log(`  score=${goodJd.score} coverage=${(goodJd.keywords.coverage * 100).toFixed(0)}% matched=${goodJd.keywords.required.filter((k) => k.matched).length}/${goodJd.keywords.required.length}`)
check('keyword category becomes measurable', goodJd.categories.find((c) => c.id === 'keywords')!.max > 0)
check('coverage above 50%', goodJd.keywords.coverage > 0.5, `${goodJd.keywords.coverage}`)
check('flags at least one missing term', goodJd.keywords.missing.length > 0)
check('score stays in range', goodJd.score > 60 && goodJd.score <= 100, `got ${goodJd.score}`)

const terms = extractKeywords(SAMPLE_JD, 40).map((c) => c.term)
console.log(`  extracted: ${terms.slice(0, 12).join(', ')}`)
check('extracts react', terms.some((t) => t.includes('react')))
check('extracts typescript', terms.some((t) => t.includes('typescript')))
check('drops stopwords', !terms.includes('the') && !terms.includes('and') && !terms.includes('you'))
check('does not include bare years', !terms.includes('2024'))

console.log('\n[3] Deliberately weak resume')
const weak: Resume = structuredClone(base)
weak.profile.email = ''
weak.profile.phone = ''
weak.profile.linkedin = ''
const exp = section(weak, 'experience')
exp.entries = [
  {
    id: 'e1', title: 'Engineer', organization: 'Somewhere', location: '', startDate: '', endDate: '',
    current: false, meta: '', link: '', tags: [], bullets: [
      'Responsible for working on various projects',
      'Helped with the website and I fixed some bugs',
      'Team player with excellent communication skills',
      'Duties included attending meetings and writting reports',
    ],
  } as Entry,
]
section(weak, 'skills').entries = [{ ...section(weak, 'skills').entries[0], tags: ['Communication', 'Teamwork', 'Leadership'] }]
weak.sections = weak.sections.filter((s) => s.kind !== 'summary')
const weakResult = analyseResume(weak)
console.log(`  score=${weakResult.score} grade=${weakResult.grade} issues=${weakResult.issues.length}`)
console.log(`  critical: ${weakResult.issues.filter((i) => i.severity === 'critical').map((i) => i.title).join(' | ')}`)
check('scores below the good resume', weakResult.score < good.score, `${weakResult.score} vs ${good.score}`)
check('flags missing email', weakResult.issues.some((i) => i.id === 'email'))
check('flags missing summary', weakResult.issues.some((i) => i.id === 'no-summary'))
check('flags no metrics', weakResult.issues.some((i) => i.id === 'quantify'))
check('flags weak openers', weakResult.issues.some((i) => i.id === 'weak-openers'))
check('flags pronouns', weakResult.issues.some((i) => i.id === 'pronouns'))
check('flags buzzwords', weakResult.issues.some((i) => i.id === 'buzz'))
check('flags typos', weakResult.issues.some((i) => i.id === 'typos'))
check('flags soft-skills-only', weakResult.issues.some((i) => i.id === 'soft-skills'))
check('flags missing dates', weakResult.issues.some((i) => i.id === 'dates'))
check('scores below 55', weakResult.score < 55, `got ${weakResult.score}`)

console.log('\n[4] Structural edge cases')
const hidden: Resume = structuredClone(base)
section(hidden, 'experience').visible = false
check('hidden experience is critical', analyseResume(hidden).issues.some((i) => i.id === 'exp-hidden'))

const empty: Resume = {
  id: 'empty', label: 'empty', updatedAt: 0,
  profile: { fullName: '', headline: '', email: '', phone: '', location: '', website: '', linkedin: '', github: '', extras: [] },
  sections: [], theme: structuredClone(base.theme), target: { role: '', company: '', jobDescription: '' },
}
const emptyResult = analyseResume(empty)
console.log(`  empty resume score=${emptyResult.score} pages=${emptyResult.stats.pages} issues=${emptyResult.issues.length}`)
check('empty resume does not crash or score high', emptyResult.score <= 12, `got ${emptyResult.score}`)
check('empty resume flagged as nothing to score', emptyResult.issues.some((i) => i.id === 'empty'))
check('empty resume reports no-page crash', emptyResult.stats.pages >= 1)

const ampersand: Resume = structuredClone(base)
ampersand.sections.push({
  id: 'awards-1', kind: 'awards', title: 'Awards & Honours', visible: true, layout: 'stacked',
  entries: [{ id: 'aw1', title: 'Best Paper', organization: 'IEEE', location: '', startDate: '2023-01', endDate: '', current: false, meta: '', link: '', bullets: [], tags: [] }],
})
check('recognises "Awards & Honours" heading', !analyseResume(ampersand).issues.some((i) => i.id === 'headings'))

const dotted: Resume = structuredClone(base)
dotted.theme.dateFormat = 'YYYY.MM'
check('parse view reads YYYY.MM date ranges', simulateParse(dotted).fields.find((f) => f.label === 'Date ranges')!.ok)

const renamed: Resume = structuredClone(base)
section(renamed, 'experience').title = 'Where I have worked'
check('flags non-standard heading', analyseResume(renamed).issues.some((i) => i.id === 'headings'))

const dup: Resume = structuredClone(base)
section(dup, 'experience').entries[0].bullets.push(section(dup, 'experience').entries[0].bullets[0])
check('flags duplicate bullets', analyseResume(dup).issues.some((i) => i.id === 'dupes'))

console.log('\n[5] Keyword matching behaviour')
const kw = analyseKeywords('React and TypeScript. Design systems at scale. Mentoring engineers.', 'Built React apps. Mentored two engineers. Built a design system at scale. TypeScript everywhere.')
check('matches inflected mentoring', kw.hits.some((h) => h.term === 'mentoring' && h.matched))
check('matches plural design systems', kw.hits.some((h) => h.term === 'design systems' && h.matched) || kw.hits.some((h) => h.term.includes('design') && h.matched))
check('leaves unrelated term unmatched', kw.hits.some((h) => !h.matched))

console.log('\n[6] Parse simulation')
const parse = simulateParse(base)
check('extracts email', parse.fields.find((f) => f.label === 'Email')!.ok)
check('extracts phone', parse.fields.find((f) => f.label === 'Phone')!.ok)
check('recognises all standard headings', parse.headings.every((h) => h.recognized), JSON.stringify(parse.headings.filter((h) => !h.recognized)))
check('reads every role', parse.roles.length === 2, `${parse.roles.length}`)
check('text contains bullet characters', parse.text.includes('- Rebuilt the payments checkout'))

console.log('\n[7] Bullet coach')
const rw = suggestRewrite('Responsible for managing a team of six engineers')
console.log(`  rewrite: ${rw}`)
check('rewrites duty phrasing', rw === 'Managed a team of six engineers', `got ${rw}`)
check('handles irregular gerunds', suggestRewrite('Worked on building a design system') === 'Built a design system', `got ${suggestRewrite('Worked on building a design system')}`)
check('leaves good bullets alone', suggestRewrite('Led migration of 180k lines to React') === null)
check('flags weak opener', analyseBullet('Responsible for sales').some((s) => s.id === 'weak'))
check('flags missing metric', analyseBullet('Built a website').some((s) => s.id === 'metric'))
check('clean bullet has no bad signals', analyseBullet('Cut checkout latency 46% for 2.4M users').every((s) => s.tone !== 'bad'))
check('normalises 3/2021', normaliseDateInput('3/2021') === '2021-03')
check('normalises Mar 2021', normaliseDateInput('Mar 2021') === '2021-03')

console.log(`\n${checks - failures}/${checks} checks passed`)
if (failures > 0) {
  console.log(`${failures} FAILURE(S)`)
  process.exit(1)
}

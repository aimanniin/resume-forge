/**
 * Offline scoring probe. Bundled with esbuild and run under node so the scorer
 * can be measured without a browser:
 *   npx esbuild scripts/atsprobe.ts --bundle --platform=node --format=esm \
 *     --outfile=node_modules/.cache/atsprobe.mjs --log-level=error && node node_modules/.cache/atsprobe.mjs
 */
import { analyseResume, isActionVerb, isQuantified } from '../src/lib/ats'
import { sampleResume } from '../src/lib/defaults'
import type { Resume } from '../src/types'

const clone = (r: Resume): Resume => JSON.parse(JSON.stringify(r))

function report(name: string, resume: Resume) {
  const a = analyseResume(resume)
  const cats = a.categories.map((c) => `${c.id}=${c.score}/${c.max}`).join(' ')
  const sum = a.categories.reduce((n, c) => n + c.score, 0)
  const max = a.categories.reduce((n, c) => n + c.max, 0)
  console.log(`\n### ${name}`)
  console.log(`score=${a.score} grade=${a.grade} region=${a.region} measuredMax=${a.measuredMax}`)
  console.log(`cats: ${cats}  sum=${sum}/${max}`)
  console.log(`stats: bullets=${a.stats.bullets} quantified=${a.stats.quantifiedBullets} action=${a.stats.actionBullets} pages=${a.stats.pages}`)
  console.log(`issues: ${a.issues.map((i) => `${i.id}(${i.weight})`).join(' ') || 'none'}`)
}

const base = sampleResume()
report('1 sample, no JD', clone(base))

const withJd = clone(base)
withJd.target.jobDescription =
  'Senior Frontend Engineer. React, TypeScript, design systems, accessibility, performance, testing, CI/CD, GraphQL.'
report('2 sample + JD', withJd)

/* Version numbers and years only — should NOT count as quantified */
const fake = clone(base)
const fexp = fake.sections.find((s) => s.kind === 'experience')!
fexp.entries[0].bullets = [
  'Migrated the codebase to React 18 and TypeScript 5',
  'Upgraded the build from Webpack 4 to Vite 5 in 2024',
  'Rewrote the design system documentation for version 2',
  'Moved the CI pipeline to GitHub Actions runner 2.311',
  'Converted the test suite from Jest 27 to Vitest 1',
  'Refactored the reporting module for the 2023 release',
]
report('3 only version numbers / years', fake)

/* Duty phrasing, first person, adjectives */
const weak = clone(base)
const wexp = weak.sections.find((s) => s.kind === 'experience')!
wexp.entries[0].bullets = [
  'I am responsible for the frontend team',
  'My duties include maintaining the design system',
  'Skilled in React and TypeScript',
  'Experienced with agile delivery',
  'Tasked with reporting to management',
]
wexp.entries[1].bullets = ['Based in the Kuala Lumpur office', 'Interested in platform work']
report('4 weak bullets', weak)

/* Malaysian contact details */
const my = clone(base)
my.profile.phone = '+60 12-345 6789'
my.profile.location = 'Petaling Jaya, Selangor'
report('5 MY phone + state', my)

const badMy = clone(base)
badMy.profile.phone = '(555) 123-4567'
badMy.profile.location = 'Somewhere'
report('6 MY with US phone', badMy)

const empty = clone(base)
empty.sections = empty.sections.map((s) => ({ ...s, visible: false }))
report('7 all sections hidden', empty)

/* Region handling: same content scored under each convention set */
const forcedGlobal = clone(base)
forcedGlobal.region = 'GLOBAL'
report('8 sample forced GLOBAL', forcedGlobal)

const myResume = clone(base)
myResume.region = 'MY'
myResume.profile.phone = '012-345 6789'
myResume.profile.location = 'Shah Alam, Selangor'
report('9 MY, local phone format', myResume)

const globalResume = clone(base)
globalResume.region = 'GLOBAL'
globalResume.profile.location = 'Manchester, United Kingdom'
report('10 GLOBAL, UK location', globalResume)


console.log('\n### isActionVerb')
for (const w of ['Awarded', 'Certified', 'Skilled', 'Experienced', 'Interested', 'Based', 'Embedded', 'Reduced', 'Wrote', 'Used', 'Raised', 'Migrated', 'Skilled'])
  console.log(`  ${w}: ${isActionVerb(w)}`)

// Discrimination matrix: short past-tense verbs must pass, -ed adjectives must not.
{
  const verbs = ['Fixed', 'Saved', 'Coded', 'Moved', 'Filed', 'Tested', 'Shipped', 'Logged', 'Served',
    'Raised', 'Reduced', 'Migrated', 'Refactored', 'Built', 'Led', 'Maintained', 'Used', 'Re-led']
  const adjectives = ['Skilled', 'Experienced', 'Based', 'Certified', 'Talented', 'Detailed',
    'Dedicated', 'Motivated', 'Qualified', 'Passionate', 'Proficient', 'Interested', 'Oriented',
    'Seasoned', 'Rounded', 'Groomed', 'Well-rounded', 'Self-taught', 'Red', 'Speed']
  const bad = [...verbs.filter((w) => !isActionVerb(w)), ...adjectives.filter((w) => isActionVerb(w))]
  console.log(`\n### verb/adjective matrix: ${verbs.length + adjectives.length - bad.length}/`
    + `${verbs.length + adjectives.length} correct${bad.length ? ' — wrong: ' + bad.join(', ') : ''}`)
  if (bad.length) (globalThis as { process?: { exitCode: number } }).process!.exitCode = 1
}

console.log('\n### isQuantified')
for (const s of [
  'Cut first paint by 38%',
  'Saved RM 240,000 a year',
  'Served 12k requests per minute',
  'Managed 1,200 accounts',
  'Led 8 engineers',
  'Migrated to React 18',
  'Upgraded Node 16 to 20 in 2023',
  'Worked on Python 3.11',
  'Joined in 2021',
  'Built a 2x faster pipeline',
])
  console.log(`  ${isQuantified(s) ? 'YES' : 'no '}  ${s}`)

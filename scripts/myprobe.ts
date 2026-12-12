/**
 * Malaysia-rule probe: exercises the advice-only checks (CGPA, PDPA) and the
 * language requirement, which the main probe cannot show because they depend on
 * résumé content rather than on the phone/location fields.
 *
 *   npx esbuild scripts/myprobe.ts --bundle --platform=node --format=esm \
 *     --outfile=node_modules/.cache/myprobe.mjs --log-level=error \
 *     && node node_modules/.cache/myprobe.mjs
 */
import { analyseResume } from '../src/lib/ats'
import { sampleResume } from '../src/lib/defaults'
import type { Resume } from '../src/types'

const base = (): Resume => JSON.parse(JSON.stringify(sampleResume())) as Resume

function sectionOf(r: Resume, kind: string) {
  return r.sections.find((s) => s.kind === kind)
}

function run(label: string, mutate: (r: Resume) => void) {
  const r = base()
  r.region = 'MY'
  mutate(r)
  const out = analyseResume(r)
  console.log(`\n## ${label}`)
  console.log(`   score=${out.score} grade=${out.grade} region=${out.region}`)
  console.log(`   issues: ${out.issues.map((i) => `${i.id}(${i.weight},${i.severity})`).join(' ') || 'none'}`)
  console.log(`   titles: ${out.issues.map((i) => i.title).join(' | ') || '—'}`)
}

// A — first job, Bachelor's, no CGPA written down.
run('A early-career BSc without CGPA', (r) => {
  r.target.level = 'Junior'
  const edu = sectionOf(r, 'education')
  if (edu?.entries[0]) {
    edu.entries[0].title = 'BSc (Hons) Software Engineering'
    edu.entries[0].meta = 'First Class Honours'
    edu.entries[0].bullets = []
  }
})

// B — the summary carries PDPA-sensitive lines.
run('B PDPA fields in the summary', (r) => {
  const s = sectionOf(r, 'summary')
  if (s?.entries[0]) {
    s.entries[0].bullets = [
      'Marital status: Married. Religion: Islam. Race: Malay.',
      'IC 900101-14-5567, date of birth 1 January 1999.',
      'Frontend engineer with 7 years building React products.',
    ]
  }
})

// C — languages: English only vs Bahasa Malaysia + English.
run('C English only', (r) => {
  const l = sectionOf(r, 'languages')
  if (l) r.sections = r.sections.filter((s) => s.kind !== 'languages')
})
run('C bilingual', (r) => {
  const l = sectionOf(r, 'languages')
  const entry = {
    id: 'e_lang', title: 'Languages', organization: '', location: '',
    startDate: '', endDate: '', current: false, meta: '', link: '',
    bullets: [], tags: ['Bahasa Malaysia (Native)', 'English (Professional)'],
  }
  if (l) l.entries = [entry]
  else r.sections.push({ id: 's_lang', kind: 'languages', title: 'Languages', visible: true, layout: 'stacked', entries: [entry] } as never)
})

// D — the same résumé scored globally, for contrast.
run('D early-career BSc without CGPA, GLOBAL', (r) => {
  r.region = 'GLOBAL'
  r.target.level = 'Junior'
  const edu = sectionOf(r, 'education')
  if (edu?.entries[0]) edu.entries[0].bullets = []
})

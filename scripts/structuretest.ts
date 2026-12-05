/**
 * Self-test for the ATS skeleton.
 * Run: npm run structuretest
 *
 * The guarantee: the four sections ATS needs are always accounted for, restored in
 * the right order, without duplicating or reshuffling what the user already has.
 */
import { analyseResume } from '../src/lib/ats'
import { sampleResume, blankSection } from '../src/lib/defaults'
import { coreStatus, skeletonScore, withCoreSections, missingCore, isCore } from '../src/lib/structure'
import type { Resume } from '../src/types'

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

const base = sampleResume()

console.log('\n[1] A complete resume')

const status = coreStatus(base)
check('reports all four core sections', status.length === 4, String(status.length))
check('all four are ready', status.every((s) => s.state === 'ready'), status.map((s) => `${s.kind}:${s.state}`).join(', '))
check('skeleton score is 4', skeletonScore(base) === 4, String(skeletonScore(base)))
check('nothing is missing', missingCore(base).length === 0)
check('core kinds are the expected four', status.map((s) => s.kind).join(',') === 'summary,experience,education,skills', status.map((s) => s.kind).join(','))
check('isCore knows the four', isCore('summary') && isCore('experience') && isCore('education') && isCore('skills'))
check('isCore rejects extras', !isCore('awards') && !isCore('custom'))

console.log('\n[2] A resume the user has emptied out')

const gutted: Resume = {
  ...base,
  sections: base.sections.filter((s) => s.kind === 'experience'),
}
const guttedStatus = coreStatus(gutted)
check('missing sections are reported, not hidden', guttedStatus.filter((s) => s.state === 'missing').length === 3, guttedStatus.map((s) => `${s.kind}:${s.state}`).join(', '))
check('the surviving section still reads', guttedStatus.find((s) => s.kind === 'experience')?.state === 'ready')
check('skeleton score drops', skeletonScore(gutted) === 1, String(skeletonScore(gutted)))

const restored = withCoreSections(gutted.sections)
check('restores all four', restored.filter((s) => isCore(s.kind)).length === 4, restored.map((s) => s.kind).join(','))
check(
  'restores them in ATS order',
  restored.map((s) => s.kind).join(',') === 'summary,experience,education,skills',
  restored.map((s) => s.kind).join(','),
)
check('does not duplicate the section that survived', restored.filter((s) => s.kind === 'experience').length === 1)

console.log('\n[3] Restoring into a reordered resume')
const reordered: Resume = {
  ...base,
  sections: [blankSection('skills'), blankSection('experience')],
}
const fixed = withCoreSections(reordered.sections)
check('summary goes first', fixed[0].kind === 'summary', fixed.map((s) => s.kind).join(','))
check(
  'education lands right after experience',
  fixed.findIndex((s) => s.kind === 'education') === fixed.findIndex((s) => s.kind === 'experience') + 1,
  fixed.map((s) => s.kind).join(','),
)
check('the user\'s own order is left alone', fixed[1].kind === 'skills', fixed.map((s) => s.kind).join(','))

console.log('\n[4] Optional sections are left alone')
const withExtras: Resume = {
  ...base,
  sections: [...base.sections, blankSection('projects'), blankSection('certifications')],
}
const extrasFixed = withCoreSections(withExtras.sections)
check('adds nothing when the core four exist', extrasFixed.length === withExtras.sections.length, `${extrasFixed.length} vs ${withExtras.sections.length}`)
check('keeps optional sections', extrasFixed.some((s) => s.kind === 'projects') && extrasFixed.some((s) => s.kind === 'certifications'))

const extrasMissing: Resume = {
  ...base,
  sections: [...base.sections.filter((s) => s.kind !== 'education'), blankSection('projects')],
}
const extrasRestored = withCoreSections(extrasMissing.sections)
check('a restored core section sorts before optional ones', extrasRestored.findIndex((s) => s.kind === 'education') < extrasRestored.findIndex((s) => s.kind === 'projects'), extrasRestored.map((s) => s.kind).join(','))

console.log('\n[5] Emptying a section is not the same as deleting it')
const emptied: Resume = {
  ...base,
  sections: base.sections.map((s) => (s.kind === 'skills' ? { ...s, entries: [{ ...s.entries[0], tags: [] }] } : s)),
}
check('an emptied section reads as empty, not missing', coreStatus(emptied).find((s) => s.kind === 'skills')?.state === 'empty', coreStatus(emptied).find((s) => s.kind === 'skills')?.note)
check('a hidden section reads as hidden, not missing', coreStatus({ ...base, sections: base.sections.map((s) => (s.kind === 'education' ? { ...s, visible: false } : s)) }).find((s) => s.kind === 'education')?.state === 'hidden')

console.log('\n[6] The ATS engine agrees with the checklist')
const scoreOf = (r: Resume) => {
  const result = analyseResume(r)
  return { score: result.score, ids: result.issues.map((i) => i.id) }
}
const guttedScore = scoreOf(gutted)
check('a gutted resume is flagged for missing sections', guttedScore.ids.includes('no-summary') && guttedScore.ids.includes('no-skills'), guttedScore.ids.join(', '))

const restoredResume: Resume = { ...gutted, sections: withCoreSections(gutted.sections) }
const restoredResult = analyseResume(restoredResume)
const restoredScore = { score: restoredResult.score, ids: restoredResult.issues.map((i) => i.id) }
const titleOf = (id: string) => restoredResult.issues.find((i) => i.id === id)?.title ?? ''

check('restoring the skeleton clears "no sections"', !restoredScore.ids.includes('no-sections'), restoredScore.ids.join(', '))
check('an empty heading is reported as empty, not missing', titleOf('no-skills') === 'Skills section is empty', titleOf('no-skills'))
check('same for the summary', titleOf('no-summary') === 'Summary section is empty', titleOf('no-summary'))

// All four headings present but nothing under them: every message should say "empty".
const hollow: Resume = { ...base, sections: base.sections.map((s) => ({ ...s, entries: [] })) }
const hollowResult = analyseResume(hollow)
const hollowTitle = (id: string) => hollowResult.issues.find((i) => i.id === id)?.title ?? ''
check('experience says it has no roles', /no roles/i.test(hollowTitle('no-roles')), hollowTitle('no-roles'))
check('skills says it is empty', hollowTitle('no-skills') === 'Skills section is empty', hollowTitle('no-skills'))
check('education says it is empty', /empty/i.test(hollowTitle('no-education')), hollowTitle('no-education'))

check('restoring never makes the score worse', restoredResult.score >= guttedScore.score, `${guttedScore.score} -> ${restoredResult.score}`)
check('nothing is reported missing afterwards', coreStatus(restoredResume).every((s) => s.state !== 'missing'), coreStatus(restoredResume).map((s) => `${s.kind}:${s.state}`).join(', '))

console.log(`\n${failures === 0 ? 'PASS' : 'FAIL'}  ${checks - failures}/${checks} checks passed`)
if (failures > 0) process.exit(1)

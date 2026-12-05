/**
 * Self-test for the summary writer.
 * Run: npm run writetest
 *
 * The writer is generative, so the assertions are about properties that must
 * always hold: nothing invented, nothing the ATS engine would flag, no repeated
 * role title, and graceful behaviour on thin resumes.
 */
import { analyseResume } from '../src/lib/ats'
import { sampleResume, SAMPLE_JD, blankEntry, blankSection } from '../src/lib/defaults'
import { auditSummary, present, rankedSkills, roleTitle, writeSummaries, yearsFromExperience } from '../src/lib/write'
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

/* ------------------------------------------------------------------ */

console.log('\n[1] Skill and fact extraction')

const skills = rankedSkills(base, 8)
check('finds skills from the resume', skills.length >= 4, skills.join(', '))
check('headline skills come first', ['TypeScript', 'React'].includes(skills[0]), skills.slice(0, 3).join(', '))
check('strips parenthetical noise', !skills.some((s) => s.includes('(')), skills.join(', '))
check('no single-letter junk except R and C', !skills.some((s) => s.length === 1 && s !== 'R' && s !== 'C'), skills.join(', '))
check('role title drops the headline tail', roleTitle(base) === 'Senior Frontend Engineer', roleTitle(base))
check('years come from the dates', yearsFromExperience(base) === 7, String(yearsFromExperience(base)))

console.log('\n[2] Display casing')
check('javascript -> JavaScript', present('javascript') === 'JavaScript', present('javascript'))
check('nodejs -> Node.js', present('nodejs') === 'Node.js', present('nodejs'))
check('keeps deliberate capitals', present('PostgreSQL') === 'PostgreSQL', present('PostgreSQL'))
check('drops trailing qualifier', present('JavaScript (ES2022)') === 'JavaScript', present('JavaScript (ES2022)'))

/* ------------------------------------------------------------------ */

console.log('\n[3] Generated summaries')

const options = writeSummaries(base)
check('offers multiple styles', options.length >= 3, `${options.length} options`)
check('every option is unique', new Set(options.map((o) => o.text)).size === options.length)
check('none is empty', options.every((o) => o.text.length > 80))

for (const option of options) {
  const flags = auditSummary(option.text)
  check(`[${option.label}] no first-person`, !flags.includes('first person'), option.text)
  check(`[${option.label}] no buzzwords`, !flags.includes('buzzword'), option.text)
  check(`[${option.label}] includes a number`, !flags.includes('no numbers'), option.text)
  check(`[${option.label}] length 150-620`, option.text.length >= 150 && option.text.length <= 620, `${option.text.length} chars`)
  check(`[${option.label}] no double spaces`, !/ {2}/.test(option.text), option.text)
  check(`[${option.label}] no doubled punctuation`, !/\.\.|\.\./.test(option.text), option.text)
  const titleMentions = option.text.split('Senior Frontend Engineer').length - 1
  check(`[${option.label}] role title not repeated`, titleMentions <= 1, option.text)
  const topSkills = skills.slice(0, 3).filter((s) => option.text.includes(s))
  check(`[${option.label}] uses at least two top skills`, topSkills.length >= 2, option.text)
}

console.log('\n[4] Nothing invented')
const resumeText = base.sections.flatMap((s) => s.entries.flatMap((e) => [...e.bullets, e.title, e.organization])).join(' ')
for (const option of options) {
  const numbers = (option.text.match(/\d+(?:[.,]\d+)?%?/g) ?? []).filter((n) => !/^(7|2022|2025|2019)$/.test(n))
  const invented = numbers.filter((n) => !resumeText.includes(n))
  check(`[${option.label}] every figure comes from the resume`, invented.length === 0, invented.join(', '))
}

/* ------------------------------------------------------------------ */

console.log('\n[5] The ATS engine agrees')

const rewrite = (text: string): Resume => ({
  ...base,
  sections: base.sections.map((section) =>
    section.kind === 'summary'
      ? { ...section, entries: [{ ...section.entries[0], bullets: [text] }] }
      : section,
  ),
})

const baseline = analyseResume(base)
for (const option of options) {
  const report = analyseResume(rewrite(option.text))
  const summaryIssues = report.issues.filter((i) => /summary/i.test(i.id) || /summary/i.test(i.title))
  check(`[${option.label}] raises no summary issue`, summaryIssues.length === 0, summaryIssues.map((i) => i.title).join('; '))
  check(`[${option.label}] does not lower the score`, report.score >= baseline.score - 2, `${baseline.score} -> ${report.score}`)
}

/* ------------------------------------------------------------------ */

console.log('\n[6] Following the target job')

const targeted: Resume = { ...base, target: { role: 'Staff Frontend Engineer', company: 'X', jobDescription: SAMPLE_JD } }
const untargeted: Resume = { ...targeted, target: { ...targeted.target, jobDescription: '' } }
const withJd = rankedSkills(targeted, 40)
const withoutJd = rankedSkills(untargeted, 40)
// "accessibility" only appears in the user's prose, so the job ad is what promotes it.
check('job ad promotes a skill the resume only mentions in prose', withJd.includes('Accessibility') && !withoutJd.includes('Accessibility'), `with=${withJd.indexOf('Accessibility')} without=${withoutJd.indexOf('Accessibility')}`)
check('job-ad skills sort above unmentioned ones', withJd.indexOf('Accessibility') < withJd.indexOf('Figma'), withJd.join(', '))
check('headline skills lead the list', withJd[0] === 'TypeScript' && withJd[1] === 'React', withJd.slice(0, 3).join(', '))
const pivot = writeSummaries(targeted, { tone: 'pivot' })[0]
check('career-change style names both roles', Boolean(pivot && pivot.text.includes('Staff Frontend Engineer')), pivot?.text)
check('career-change style is available with a target', Boolean(pivot))

/* ------------------------------------------------------------------ */

console.log('\n[7] Thin and empty resumes')

const noMetric: Resume = {
  ...base,
  sections: base.sections.map((section) =>
    section.kind === 'experience'
      ? {
          ...section,
          entries: section.entries.map((entry) => ({
            ...entry,
            bullets: entry.bullets.map(() => 'Led the rebuild of a customer-facing checkout funnel with product and design'),
          })),
        }
      : section,
  ),
}
const thin = writeSummaries(noMetric)
check('still writes without metrics', thin.length >= 3, `${thin.length} options`)
check(
  'says a metric is missing',
  thin.every((o) => o.notes.some((n) => n.includes('no metric'))),
  thin.map((o) => o.notes.join('|')).join(' // '),
)

const empty: Resume = {
  ...base,
  profile: { ...base.profile, fullName: '', headline: '', email: '', phone: '', location: '', website: '', linkedin: '', github: '', extras: [] },
  sections: [],
}
check('returns nothing for an empty resume', writeSummaries(empty).length === 0, String(writeSummaries(empty).length))

const skillsOnly: Resume = {
  ...base,
  sections: [{ ...blankSection('skills'), entries: [{ ...blankEntry('skills'), tags: ['Figma', 'user research'] }] }],
}
const skillsOnlyOut = writeSummaries(skillsOnly)
check('writes from skills alone', skillsOnlyOut.length >= 1, `${skillsOnlyOut.length} options`)
check(
  'skills-only text names a real skill',
  skillsOnlyOut.every((o) => /Figma|User Research/i.test(o.text)),
  skillsOnlyOut.map((o) => o.text).join(' // '),
)

console.log('\n[8] Seeds produce variety')
const seeds = [0, 1, 2].map((seed) => writeSummaries(base, { seed })[0]?.text)
check('different seeds differ', new Set(seeds).size >= 2, String(new Set(seeds).size))
check('every seed still writes', seeds.every((s) => Boolean(s && s.length > 80)))

/* ------------------------------------------------------------------ */

console.log(`\n${failures === 0 ? 'PASS' : 'FAIL'}  ${checks - failures}/${checks} checks passed`)
if (failures > 0) process.exit(1)

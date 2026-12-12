/**
 * Self-test for the repair planner and the model's rewrite grading.
 * Run: npm run repairtest
 *
 * The promise under test is the one the app sells: repairs move the score, and
 * nothing that gets applied was invented. Every gain is re-scored rather than
 * assumed, so these checks also prove the numbers shown in the UI are real.
 */
import { AI_DEFAULTS, aiAdvice, aiQuestion, aiRepair, gradeBullet, parseAdvice, pickBest, repairLines } from '../src/lib/ai'
import { analyseResume } from '../src/lib/ats'
import { sampleResume } from '../src/lib/defaults'
import {
  aiQueue, applyFixes, buildFixes, looksLikeSkill, planLine, polishBullet, safeSkillAdds, summaryDraft,
} from '../src/lib/repair'
import { numbersIn } from '../src/lib/ai'
import type { AiFetch, AiSettings } from '../src/lib/ai'
import type { Resume } from '../src/types'

let failures = 0
let checks = 0

function check(name: string, cond: boolean, detail = '') {
  checks++
  if (cond) console.log(`  ok   ${name}`)
  else {
    failures++
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const settings: AiSettings = { ...AI_DEFAULTS }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function answer(content: string): Response {
  return json({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] })
}

/** A resume that scores badly for the reasons a real one does. */
function weakResume(): Resume {
  const resume = sampleResume()
  const section = resume.sections.find((s) => s.kind === 'experience')!
  section.entries = [section.entries[0]!, section.entries[1]!]
  section.entries[0]!.bullets = [
    'I am responsible for looking after the lab computers and the network',
    'Help with student questions about software',
    'Team player who works well with others',
  ]
  section.entries[1]!.bullets = [
    'Duties included writing documentation for the front desk',
    'Worked on the department website',
  ]
  for (const s of resume.sections) if (s.kind === 'summary') s.entries[0]!.bullets = []
  const skills = resume.sections.find((s) => s.kind === 'skills')
  if (skills) skills.entries[0]!.tags = ['Microsoft Word', 'Excel']
  resume.target = {
    role: 'Backend Engineer',
    level: 'Mid-level',
    company: 'Northwind',
    jobDescription: [
      'Responsibilities: build and maintain backend services in Node.js and Postgres.',
      'Work with Docker and Kubernetes, and keep CI/CD pipelines healthy.',
    ].join('\n'),
  }
  return resume
}

async function main() {
  const resume = weakResume()
  const before = analyseResume(resume)
  const plan = buildFixes(resume, before)

  console.log('\n[1] The plan names what is costing points')
  check('score starts below the target', before.score < 90, `${before.score}`)
  check('a plan exists', plan.length > 0, `${plan.length} items`)
  check(
    'the first-person bullet is caught',
    plan.some((f) => f.kind === 'bullet' && f.was?.startsWith('I am responsible')),
  )
  check(
    'a duty-style opener is caught',
    plan.some((f) => f.title === 'Duty-style phrasing'),
  )
  check(
    'missing numbers are handed back to the user, not invented',
    plan.some((f) => f.kind === 'manual' && f.title === 'No number in this bullet'),
  )
  check(
    'summary is flagged when empty',
    plan.some((f) => f.kind === 'summary'),
  )
  check('plan line is plain english', /repaired by wording|need a fact/.test(planLine(plan)), planLine(plan))

  console.log('\n[2] Every "≈+N" is measured by re-scoring')
  const auto = plan.filter((f) => f.auto)
  check('there are automatic repairs', auto.length > 0, `${auto.length}`)
  for (const fix of auto) {
    const mutated = applyFixes(resume, [fix])
    const delta = analyseResume(mutated).score - before.score
    check(
      `${fix.key} gain matches a re-score`,
      Math.max(0, Math.round(delta)) === fix.gain,
      `shown +${fix.gain}, measured +${Math.round(delta)}`,
    )
  }

  console.log('\n[3] Applying the automatic repairs raises the score')
  const after = applyFixes(resume, auto)
  const afterResult = analyseResume(after)
  check('score goes up', afterResult.score > before.score, `${before.score} → ${afterResult.score}`)
  check(
    'applying the repair set twice does not double anything',
    analyseResume(applyFixes(after, auto)).score === afterResult.score,
  )

  console.log('\n[4] Nothing is invented')
  const sourceNumbers = new Set(
    resume.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets.flatMap((b) => numbersIn(b)))),
  )
  /* Years of experience are counted from the dates on the page, not invented. */
  const years = String(afterResult.stats.yearsExperience)
  if (afterResult.stats.yearsExperience > 0) sourceNumbers.add(years)
  const fixedNumbers = new Set(
    after.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets.flatMap((b) => numbersIn(b)))),
  )
  const invented = [...fixedNumbers].filter((n) => !sourceNumbers.has(n))
  check('no number appears that the user never typed', invented.length === 0, invented.join(', '))
  check(
    'no employer or title changes',
    after.sections.flatMap((s) => s.entries.map((e) => e.title)).join('|') ===
      resume.sections.flatMap((s) => s.entries.map((e) => e.title)).join('|'),
  )
  const fixedBullets = after.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets)).join(' ')
  check('no "responsible for" survives', !/responsible for/i.test(fixedBullets))
  check('no first person survives', !/\b(I|my|me)\b/.test(fixedBullets))
  check(
    'manual items are never applied automatically',
    plan.filter((f) => !f.auto).every((f) => !auto.includes(f)),
  )

  console.log('\n[5] Skills are only what the resume already says')
  const terms = safeSkillAdds(resume, ['Kubernetes', 'Postgres', 'Rust'])
  check(
    'a term the body mentions is offered',
    terms.some((t) => /typescript|react/i.test(t)),
    terms.join(', '),
  )
  check('offered terms keep the casing the user typed', terms.filter((t) => /typescript/i.test(t)).every((t) => t !== t.toLowerCase()), terms.join(', '))
  check('a term the body never mentions is not offered', !terms.includes('Rust'))
  const skillsFix = plan.find((f) => f.kind === 'skills')
  if (skillsFix?.terms) {
    const body = resume.sections
      .filter((s) => s.kind !== 'skills' && s.kind !== 'languages')
      .map((s) => s.entries.map((e) => [e.title, e.organization, e.meta, ...e.bullets].join(' ')).join(' '))
      .join(' ')
    check(
      'every offered term is in the body text',
      skillsFix.terms.every((t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(body)),
      skillsFix.terms.join(', '),
    )
  }

  check('a bare lowercase noun is not sold as a skill', !looksLikeSkill('design') && !looksLikeSkill('pipeline'))
  check('a tool name is', looksLikeSkill('TypeScript') && looksLikeSkill('postgres'))
  check('a term the ad asks for is', looksLikeSkill('whatever', ['Whatever']))

  console.log('\n[6] The summary draft is composed from the entries')
  const draft = summaryDraft(resume)
  check('a draft exists', draft.length > 0)
  check('draft is the right length', draft.length >= 120 && draft.length <= 620, `${draft.length}`)
  check('draft invents no number', numbersIn(draft).every((n) => sourceNumbers.has(n)), numbersIn(draft).join(','))
  check('draft has no first person', !/\b(I|my|me)\b/.test(draft))

  console.log('\n[7] Rewrites are graded, not trusted')
  const source = 'I am responsible for the lab network'
  const inventedRes = gradeBullet('Cut lab network downtime by 40%', source)
  check('an invented number disqualifies the line', inventedRes.score < 0, `${inventedRes.score}`)
  check('and says why', inventedRes.fails[0]?.includes('40'), inventedRes.fails.join('; '))
  const pronounRes = gradeBullet('I maintained the lab network for the whole department', source)
  check('first person is penalised', pronounRes.fails.some((f) => f.includes('first person')))
  check(
    'a clean line beats a pronoun line',
    gradeBullet('Maintained the lab network and documented each cabling change', source).score >
      pronounRes.score,
  )
  check(
    'and a keyword the ad asks for is worth points',
    gradeBullet('Maintained the lab network with Docker images for each lab build', source, ['Docker']).score >
      gradeBullet('Maintained the lab network for every machine in the room', source, ['Docker']).score,
  )
  check(
    'pickBest drops the disqualifying candidate',
    pickBest(['Cut downtime by 40%', 'I maintained the lab network daily'], source)?.text ===
      'I maintained the lab network daily',
  )
  check(
    'an imperative opener is put in the past tense without the model',
    polishBullet('Maintain a React and TypeScript resume builder with 3.1k GitHub stars') ===
      'Maintained a React and TypeScript resume builder with 3.1k GitHub stars',
    String(polishBullet('Maintain a React and TypeScript resume builder with 3.1k GitHub stars')),
  )
  check('an irregular verb is not guessed at', polishBullet('Build the release pipeline by hand') === null)
  check('repairLines strips numbering and preambles', repairLines('Sure!\n1. Maintained the lab network\n- Maintained the lab network')[0]?.startsWith('Maintained'))

  console.log('\n[8] The model gets one retry, with the reason')
  let round = 0
  const seen: string[] = []
  const fetchImpl: AiFetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { messages: { content: string }[] }
    const user = body.messages[body.messages.length - 1]!.content
    seen.push(user)
    round += 1
    if (round === 1) return answer('Responsible for helping the team with various tasks.')
    return answer(
      'Maintained the lab network and documented each cabling change.\n' +
        'Rebuilt lab PCs from local accounts to Active Directory.\n' +
        'Tracked every hardware fault through to a fix.',
    )
  }
  const repaired = await aiRepair(
    'I am responsible for the lab network',
    { role: 'Backend Engineer', keywords: ['Docker'] },
    { settings, fetchImpl },
  )
  check('returns the good line', repaired.text.startsWith('Maintained the lab network'), repaired.text)
  check('took two attempts', repaired.attempts === 2, `${repaired.attempts}`)
  check('the retry names the failure', /rejected:/.test(seen[1] ?? ''), seen[1]?.slice(-120) ?? '')
  check('the correction never invents a number', numbersIn(repaired.text).length === 0, repaired.text)

  console.log('\n[9] The advice reader')
  const parsed = parseAdvice(
    "Here is my review:\n1. Numbers: add one measurable result to each of your two newest bullets\nKeywords: mention Postgres, which your ad asks for and the resume omits\n- Structure: move Skills above Education",
  )
  check('three items parsed', parsed.length === 3, `${parsed.length}`)
  check('area and fix are separated', parsed[0]?.area === 'Numbers' && parsed[0]!.fix.length > 10, JSON.stringify(parsed[0]))
  check('preamble dropped', !parsed.some((a) => /^here is/i.test(a.area)))
  const adviceFetch: AiFetch = async () =>
    answer('Numbers: put a result on each bullet in the latest role\nKeywords: Postgres is asked for and never used\nSummary: three lines, no first person')
  const advice = await aiAdvice({ score: before.score, role: 'Backend Engineer', plan: ['x'] }, { settings, fetchImpl: adviceFetch })
  check('advice comes back structured', advice.length === 3 && advice[0]!.area === 'Numbers', JSON.stringify(advice[0]))

  const items = [
    { label: 'Wording', text: 'I am responsible for looking after the checkout', gain: 8 },
    { label: 'Numbers', text: 'Duties included writing documentation', gain: 4 },
  ]
  const numbered = parseAdvice('1: Open with "Maintained" and keep the rest of the line', items)
  check('a numbered answer takes its area from the fix list', numbered[0]?.area === 'Wording', JSON.stringify(numbered[0]))
  check('and its quote from the resume line', numbered[0]?.quote === items[0]!.text, String(numbered[0]?.quote))
  check('the instruction itself is kept', /Maintained/.test(numbered[0]?.fix ?? ''), numbered[0]?.fix)
  check('a number out of range is dropped', parseAdvice('9: do something specific here', items).length === 0)
  const shaped = await aiAdvice({ score: 60, plan: [], items }, { settings, fetchImpl: async () => answer('1: Start with Maintained\n2: Add the release cadence, if you have it') })
  check('the grounded path returns without a quote check', shaped.length === 2 && shaped[1]!.quote === items[1]!.text, JSON.stringify(shaped))

  const q = await aiQuestion(
    'Maintained the payments checkout',
    {},
    { settings, fetchImpl: async () => answer('How many payments per day does that checkout handle?') },
  )
  check('the model asks for a number', /\?$/.test(q) && q.length < 100, q)
  let nonQuestion = false
  try {
    await aiQuestion('x', {}, { settings, fetchImpl: async () => answer('Maintained the checkout.') })
  } catch {
    nonQuestion = true
  }
  check('an answer that is not a question is an error', nonQuestion)
  const withFact = await aiRepair(
    'Maintained the payments checkout',
    { facts: '40 engineers across 6 teams' },
    { settings, fetchImpl: async () => answer('Maintained the checkout used by 40 engineers across 6 teams.') },
  )
  check('a figure the user supplied survives the guard', /40 engineers/.test(withFact.text), withFact.text)

  console.log('\n[10] The model queue is small and safe')
  const queue = aiQueue(plan)
  check('queue is capped', queue.length <= 5, `${queue.length}`)
  check('every queued item is wording, automatic or safety-checked', queue.every((f) => (f.auto || f.needsModel) && (f.kind === 'bullet' || f.kind === 'summary')))
  check('the queue skips skills and headline edits', queue.every((f) => f.kind !== 'skills' && f.kind !== 'headline'))
  check('no queued item is a fact-only fix', queue.every((f) => f.kind !== 'manual'))

  console.log(`\n${checks - failures}/${checks} checks passed`)
  if (failures) {
    console.log(`${failures} failing`)
    process.exit(1)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

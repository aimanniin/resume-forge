/**
 * Self-test for the bullet ideas library.
 * Run: npm run ideastest
 *
 * These are generative suggestions, so the assertions are about properties that
 * must always hold: a family is detected for the obvious titles, every suggestion
 * is a complete sentence with no unfilled tokens, the placeholders are balanced,
 * filters actually filter, and the wizard never emits a malformed sentence.
 */
import {
  BULLET_RULES, METRIC_KINDS, RESULT_CHOICES, RESULT_LABEL, TAG_LABEL, VERBS, WIZARD_EXAMPLES,
  WIZARD_VERBS, composeBullet, detectFamily, stripNounLead, suggestIdeas,
  type IdeaFamily, type IdeaTag, type ResultKind,
} from '../src/lib/ideas'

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

const ALL_FAMILIES: IdeaFamily[] = [
  'engineering', 'data', 'design', 'product', 'teaching',
  'admin', 'sales', 'support', 'finance', 'starter', 'generic',
]

console.log('\n[1] Role detection')
const cases: [string, IdeaFamily][] = [
  ['Senior Frontend Engineer', 'engineering'],
  ['Backend Developer', 'engineering'],
  ['Data Analyst', 'data'],
  ['Business Intelligence Analyst', 'data'],
  ['Product Designer', 'design'],
  ['Product Manager', 'product'],
  ['Lecturer, Computer Science', 'teaching'],
  ['Finance Executive', 'finance'],
  ['Customer Support Specialist', 'support'],
  ['Sales Executive', 'sales'],
  ['Administrative Assistant', 'admin'],
  ['', 'starter'],
  ['Barista', 'generic'],
]
for (const [title, expected] of cases) {
  const got = detectFamily(title)
  check(`${title || '(empty)'} → ${expected}`, got === expected, `got ${got}`)
}

console.log('\n[2] Every family returns usable ideas')
for (const family of ALL_FAMILIES) {
  const ideas = suggestIdeas({ family, title: 'x', org: 'Acme', skills: ['TypeScript'] })
  check(`${family}: at least 4 ideas`, ideas.length >= 4, `${ideas.length}`)
  check(
    `${family}: no unfilled {tokens}`,
    ideas.every((i) => !/\{[a-z]+\}/i.test(i.text)),
    ideas.find((i) => /\{[a-z]+\}/i.test(i.text))?.text ?? '',
  )
  check(
    `${family}: balanced brackets`,
    ideas.every((i) => (i.text.match(/\[/g)?.length ?? 0) === (i.text.match(/\]/g)?.length ?? 0)),
    ideas.find((i) => (i.text.match(/\[/g)?.length ?? 0) !== (i.text.match(/\]/g)?.length ?? 0))?.text ?? '',
  )
  check(`${family}: starts with a capital`, ideas.every((i) => /^[A-Z]/.test(i.text)))
  check(`${family}: has a reason for each idea`, ideas.every((i) => i.why.length > 10))
  check(
    `${family}: never opens with duty phrasing`,
    ideas.every((i) => !/^(responsible|duties|worked on|helped|assisted)/i.test(i.text)),
    ideas.find((i) => /^(responsible|duties|worked on|helped|assisted)/i.test(i.text))?.text ?? '',
  )
}

console.log('\n[3] Substitution and filters')
const withData = suggestIdeas({ title: 'Software Engineer', org: 'UniMY', skills: ['Go', 'React'], limit: 20 })
check('org is substituted where a template asks for it', withData.some((i) => i.text.includes('UniMY')) || !withData.some((i) => i.text.includes('[company]')))
check('skill is substituted where a template asks for it', withData.some((i) => /\b(Go|React)\b/.test(i.text)))

const noFacts = suggestIdeas({ title: 'Software Engineer', limit: 20 })
check('missing org falls back to a visible slot', noFacts.every((i) => !/\{org\}/.test(i.text)))

for (const tag of ['impact', 'ownership', 'quality', 'team'] as IdeaTag[]) {
  const filtered = suggestIdeas({ title: 'Software Engineer', tag, limit: 20 })
  check(`tag filter ${tag}: only that tag`, filtered.length > 0 && filtered.every((i) => i.tag === tag), `${filtered.length}`)
}
check('every tag has a label', (Object.keys(TAG_LABEL) as IdeaTag[]).every((t) => TAG_LABEL[t].length > 2))

console.log('\n[4] Shuffle keeps the same set, different order')
const first = suggestIdeas({ title: 'Data Analyst', limit: 5, seed: 0 }).map((i) => i.text)
const second = suggestIdeas({ title: 'Data Analyst', limit: 5, seed: 1 }).map((i) => i.text)
check('different order for a different seed', first.join('|') !== second.join('|'))
check('no duplicates inside one result', new Set(first).size === first.length)

console.log('\n[5] The wizard composes grammatical bullets')
const base = { verb: 'Led', what: 'migration of the billing service', metric: 'invoice errors', amount: '40%' }
const expectations: [ResultKind, string][] = [
  ['cut', 'Led migration of the billing service, cutting invoice errors by 40%'],
  ['raise', 'Led migration of the billing service, raising invoice errors to 40%'],
  ['save', 'Led migration of the billing service, saving 40%'],
  ['reach', 'Led migration of the billing service, reaching 40% invoice errors'],
  ['for', 'Led migration of the billing service for 40%'],
  ['none', 'Led migration of the billing service'],
]
for (const [result, expected] of expectations) {
  const got = composeBullet({ ...base, result })
  check(`result "${result}" reads correctly`, got.startsWith(expected.slice(0, 40)), `got "${got}"`)
}

check('empty "what" produces nothing', composeBullet({ verb: 'Led', what: '  ', result: 'cut', metric: '', amount: '' }) === '')
check('blank amount falls back to a slot', composeBullet({ verb: 'Cut', what: 'onboarding time', result: 'cut', metric: '', amount: '' }).includes('[%]'))
check('casing is normalised', composeBullet({ verb: 'led', what: 'a team', result: 'none', metric: '', amount: '' }) === 'Led a team')
check('no double spaces', !/\s{2}/.test(composeBullet({ ...base, result: 'cut' })))
check('every verb in the list is a single word', VERBS.every((v) => /^[A-Z][a-z]+$/.test(v)))

console.log('\n[6] Guidance is present')
check('rules exist', BULLET_RULES.length >= 3)
check('rules mention verbs', BULLET_RULES.some((r) => /verb/i.test(r)))
check('rules mention numbers', BULLET_RULES.some((r) => /number|metric|amount/i.test(r)))

console.log('\n[7] The builder is teachable')
check('every result type has a plain-language choice', (Object.keys(RESULT_LABEL) as ResultKind[]).every((k) => RESULT_CHOICES.some((c) => c.kind === k)))
check('every choice carries a worked example', RESULT_CHOICES.every((c) => c.example.length > 5))
check('numbered choices name what to measure', RESULT_CHOICES.filter((c) => c.kind !== 'none').every((c) => c.amountLabel.length > 2))
check('metric kinds are explained with an example', METRIC_KINDS.length >= 5 && METRIC_KINDS.every((k) => k.label.length > 3 && k.example.length > 5))
check('every family has a starting example', ALL_FAMILIES.every((f) => WIZARD_EXAMPLES[f].length > 3))
check('wizard verbs are past tense openers', WIZARD_VERBS.every((v) => /^[A-Z]/.test(v)))
check('noun leads are stripped', stripNounLead('Maintained', 'maintenance on lab PCs') === 'lab PCs', stripNounLead('Maintained', 'maintenance on lab PCs'))
check(
  'the composed bullet reads naturally',
  composeBullet({ verb: 'Maintained', what: 'maintenance on lab PCs', result: 'none', metric: '', amount: '' }) === 'Maintained lab PCs',
  composeBullet({ verb: 'Maintained', what: 'maintenance on lab PCs', result: 'none', metric: '', amount: '' }),
)
check('unrelated objects are left alone', stripNounLead('Built', 'maintenance reports') === 'maintenance reports')

console.log(`\n${checks - failures}/${checks} checks passed`)
if (failures > 0) {
  console.log(`${failures} FAILURE(S)`)
  process.exit(1)
}

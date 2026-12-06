/**
 * Self-test for the plain-English → ATS rewriter.
 * Run: npm run rewritetest
 *
 * The output is generated text, so the assertions mix exact expectations for the
 * sentences we designed the rules around with properties that must hold for
 * everything: one action per bullet, a past-tense opening verb, no pronouns, no
 * invented numbers, balanced brackets, and a metric slot that produces a
 * grammatical sentence when filled.
 */
import { isActionVerb } from '../src/lib/ats'
import {
  baseOf, insertMetric, pastOf, regularPast, rewriteBullets, splitClauses,
} from '../src/lib/rewrite'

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

console.log('\n[1] The sentence this feature exists for')
const example = rewriteBullets(
  'I do maintenance on lab pc then upgrade from local user to use active directory',
)
check('splits into two bullets', example.bullets.length === 2, `${example.bullets.length}`)
check(
  'first bullet',
  example.bullets[0]?.text === 'Maintained lab PCs',
  example.bullets[0]?.text,
)
check(
  'second bullet borrows the object and standardises the product name',
  example.bullets[1]?.text === 'Upgraded lab PCs from local user accounts to Active Directory',
  example.bullets[1]?.text,
)
check(
  'records the pronoun removal',
  example.bullets[0]?.changes.some((c) => c.kind === 'pronoun'),
)
check(
  'records the term fixes',
  example.bullets[1]?.changes.some((c) => c.kind === 'term' && c.to === 'Active Directory'),
)
check('nothing left unparsed', example.unparsed.length === 0, example.unparsed.join(' | '))

console.log('\n[2] Plain sentences become past-tense bullets')
const plain: [string, string][] = [
  ['I manage the team', 'Managed the team'],
  ['managing the team', 'Managed the team'],
  ['I manages the rota', 'Managed the rota'],
  ['I wrote weekly reports', 'Wrote weekly reports'],
  ['I run backups', 'Ran backups'],
  ['I lead the project', 'Led the project'],
  ['I set up VPN accounts', 'Set up VPN accounts'],
  ['I am responsible for managing the team', 'Managed the team'],
  ['I helped customers with login problems', 'Supported customers with login problems'],
  ['worked on the onboarding pack', 'Contributed to the onboarding pack'],
  ['I did data entry for the finance team', 'Entered data for the finance team'],
  ['I fix lab PCs', 'Fixed lab PCs'],
  ['I taught networking', 'Taught networking'],
  ['I maintain lab pc', 'Maintained lab PCs'],
]
for (const [input, expected] of plain) {
  const got = rewriteBullets(input).bullets[0]?.text ?? ''
  check(`"${input}" → "${expected}"`, got === expected, got)
}

console.log('\n[3] One action per bullet')
const splits: [string, number][] = [
  ['fixed lab PCs; installed software', 2],
  ['fixed lab PCs then installed software', 2],
  ['fixed lab PCs\ninstalled software', 2],
  ['maintained lab PCs and printers', 1],
  ['troubleshot network issues and configured DHCP', 2],
  ['I fixed lab PCs, I installed software', 2],
  ['I also ran the backups', 1],
]
for (const [input, expected] of splits) {
  const got = splitClauses(input).length
  check(`${JSON.stringify(input)} → ${expected} clause(s)`, got === expected, `${got}`)
}

console.log('\n[4] Product names and phrasing')
const terms: [string, string][] = [
  ['I use excel to track tickets', 'Used Excel to track tickets'],
  ['configure dhcp', 'Configured DHCP'],
  ['I installed windows server', 'Installed Windows Server'],
  ['support active directory', 'Supported Active Directory'],
]
for (const [input, expected] of terms) {
  const got = rewriteBullets(input).bullets[0]?.text ?? ''
  check(`"${input}" → "${expected}"`, got === expected, got)
}
check(
  'ordinary words containing a product name are untouched',
  rewriteBullets('I wrote excellent documentation').bullets[0]?.text === 'Wrote excellent documentation',
  rewriteBullets('I wrote excellent documentation').bullets[0]?.text,
)

console.log('\n[5] The metric slot')
const m1 = rewriteBullets('I do maintenance on lab PCs').bullets[0]
check('bullet with no number is flagged', m1?.needsMetric === true)
check('slot sits after the verb', m1?.metricAt === 'Maintained'.length + 1, String(m1?.metricAt))
check('filling the slot reads correctly', m1 ? insertMetric(m1, '30') === 'Maintained 30 lab PCs' : false, m1 && insertMetric(m1, '30'))
check(
  'a hint names what to count',
  Boolean(m1?.metricHint.includes('lab PCs')),
  m1?.metricHint,
)
const m2 = rewriteBullets('I migrated 40 users to Active Directory').bullets[0]
check('a bullet that already has a number is not flagged', m2?.needsMetric === false)
check('no slot offered when no number is needed', m2?.metricAt === null)
const m3 = rewriteBullets('I managed the team').bullets[0]
check('articles block a misplaced count', m3?.metricAt === null, String(m3?.metricAt))
check('people verbs ask for a headcount', Boolean(m3?.metricHint.includes('people')), m3?.metricHint)
const m4 = rewriteBullets('I automated monthly reports').bullets[0]
check('outcome verbs ask for a delta', Boolean(m4?.metricHint.includes('How much')), m4?.metricHint)

console.log('\n[6] Property checks across a corpus')
const corpus = [
  'I do maintenance on lab pc then upgrade from local user to use active directory',
  'I manage a team of 5 and wrote weekly reports',
  'I helped customers with login problems',
  'maintaining lab PCs and printers',
  'worked on the onboarding pack',
  'ran backups; set up VPN accounts',
  'I fix lab pc then reinstall windows then help students',
  'I install software on lab PCs using active directory',
  'taught networking to 40 students',
  'did data entry for the finance team',
  'I use excel to track tickets then automate monthly report',
  'troubleshoot network issues and configure dhcp',
  'Led migration of billing service, cutting invoices by 40%',
  'I troubleshoot the printer for the admin office',
]
const allBullets = corpus.flatMap((line) => rewriteBullets(line).bullets)
check('corpus produced bullets', allBullets.length >= corpus.length, `${allBullets.length}`)
check(
  'every bullet opens with an action verb',
  allBullets.every((b) => isActionVerb(b.text.split(/\s+/)[0])),
  allBullets.find((b) => !isActionVerb(b.text.split(/\s+/)[0]))?.text,
)
check('every bullet is capitalised', allBullets.every((b) => /^[A-Z]/.test(b.text)))
check('no first-person pronouns survive', allBullets.every((b) => !/\b(i|me|my|we|our)\b/i.test(b.text)))
check('no double spaces', allBullets.every((b) => !/\s{2}/.test(b.text)))
check('no trailing full stop', allBullets.every((b) => !b.text.endsWith('.')))
check(
  'brackets are balanced',
  allBullets.every((b) => (b.text.match(/\[/g)?.length ?? 0) === (b.text.match(/\]/g)?.length ?? 0)),
)
check(
  'no numbers are invented',
  corpus.every((line) => {
    const hasNumber = /\d/.test(line)
    return rewriteBullets(line).bullets.every((b) => hasNumber || !/\d/.test(b.text))
  }),
)

console.log('\n[7] Unparseable text is handed back, not guessed')
const junk = rewriteBullets('I like working with people')
check('nothing is invented for a non-action sentence', junk.bullets.length === 0, `${junk.bullets.length}`)
check('the original is returned', junk.unparsed[0] === 'I like working with people', junk.unparsed[0])

console.log('\n[8] Already-good bullets come back unchanged')
const good = 'Led migration of billing service, cutting invoices by 40%'
const rewritten = rewriteBullets(good).bullets[0]
check('same text', rewritten?.text === good, rewritten?.text)
check('no changes recorded', rewritten?.changes.length === 0, JSON.stringify(rewritten?.changes))

console.log('\n[9] Conjugation table')
const verbs: [string, string][] = [
  ['plan', 'planned'], ['stop', 'stopped'], ['visit', 'visited'], ['edit', 'edited'],
  ['test', 'tested'], ['open', 'opened'], ['submit', 'submitted'], ['refer', 'referred'],
  ['study', 'studied'], ['use', 'used'], ['install', 'installed'], ['manage', 'managed'],
  ['configure', 'configured'], ['fix', 'fixed'], ['apply', 'applied'], ['carry', 'carried'],
  ['log', 'logged'], ['ship', 'shipped'], ['troubleshoot', 'troubleshot'], ['set', 'set'],
]
for (const [base, expected] of verbs) {
  check(`${base} → ${expected}`, pastOf(base) === expected, pastOf(base))
}
check('re- prefixed verbs keep the prefix', pastVerb('reinstall') === 'reinstalled', pastVerb('reinstall'))
check('regular past keeps silent e', regularPast('service') === 'serviced', regularPast('service'))

function pastVerb(word: string): string {
  const base = baseOf(word)
  return base ? pastOf(base) : ''
}

console.log('\n[10] Empty and whitespace input')
for (const input of ['', '   ', '\n\n']) {
  const out = rewriteBullets(input)
  check(`${JSON.stringify(input)} yields nothing`, out.bullets.length === 0 && out.unparsed.length === 0)
}

console.log(`\n${checks - failures}/${checks} checks passed`)
if (failures > 0) {
  console.log(`${failures} FAILURE(S)`)
  process.exit(1)
}

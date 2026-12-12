/**
 * Self-test for the local-model client.
 * Run: npm run aitest
 *
 * No model is required and nothing hits the network: every call takes an
 * injected `fetch`, so the wire format, the failure messages the user sees and —
 * most importantly — the "a number the user never gave is flagged, not inserted"
 * rule are all asserted here.
 */
import {
  AI_DEFAULTS, AiError, aiBullets, aiJobAd, bulletPrompt, chat, chatUrl, checkAi, cleanAd, cleanLine,
  clipInput, inventedNumbers, jobAdPrompt, modelInstalled, modelsUrl, numbersIn, parseBullets,
  polishPrompt, trimBase,
  type AiFetch, type AiSettings,
} from '../src/lib/ai'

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

const settings: AiSettings = { ...AI_DEFAULTS }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

interface Call {
  url: string
  init?: RequestInit
}

/** Records every request and answers from a handler, so the body can be inspected. */
function fakeFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = []
  const f: AiFetch = async (url, init) => {
    calls.push({ url, init })
    return handler(url, init)
  }
  return { f, calls }
}

async function catchError(fn: () => Promise<unknown>): Promise<AiError | null> {
  try {
    await fn()
    return null
  } catch (error) {
    return error instanceof AiError ? error : null
  }
}

async function main() {
  console.log('\n[1] Addresses')

  check('default points at local Ollama', chatUrl(AI_DEFAULTS.baseUrl) === 'http://127.0.0.1:11434/v1/chat/completions', chatUrl(AI_DEFAULTS.baseUrl))
  check('trailing slash tolerated', chatUrl('http://127.0.0.1:11434/') === 'http://127.0.0.1:11434/v1/chat/completions')
  check('double slash tolerated', chatUrl('http://127.0.0.1:11434//') === 'http://127.0.0.1:11434/v1/chat/completions')
  check('a full endpoint is left alone', chatUrl('https://api.example.com/v1/chat/completions') === 'https://api.example.com/v1/chat/completions')
  check('blank base falls back to the default', trimBase('  ') === AI_DEFAULTS.baseUrl)
  check('models url is Ollama native', modelsUrl('http://127.0.0.1:11434/') === 'http://127.0.0.1:11434/api/tags')
  check('modelInstalled is permissive without a list', modelInstalled(null, 'anything') === true)
  check('modelInstalled checks the real list', modelInstalled({ state: 'ready', models: ['a'], message: '', checkedAt: 0 }, 'b') === false)

  console.log('\n[2] Checking the server')

  {
    const { f } = fakeFetch(() => {
      throw new Error('ECONNREFUSED')
    })
    const status = await checkAi(settings, f)
    check('refused connection is offline', status.state === 'offline', status.state)
    check('offline message names the fix', /ollama serve/i.test(status.message), status.message)
    check('offline message mentions the origin flag', status.message.includes('OLLAMA_ORIGINS'))
  }

  {
    const { f } = fakeFetch(() => json({ models: [] }))
    const status = await checkAi(settings, f)
    check('empty model list is no-model', status.state === 'no-model', status.state)
    check('no-model says how to pull', status.message.includes(`ollama pull ${settings.model}`), status.message)
  }

  {
    const { f } = fakeFetch(() => json({ models: [{ name: 'llama3.2:3b' }] }))
    const status = await checkAi(settings, f)
    check('a different model is still no-model', status.state === 'no-model', status.state)
    check('no-model lists what is installed', status.message.includes('llama3.2:3b'), status.message)
    check('no-model keeps the installed names', status.models.join() === 'llama3.2:3b')
  }

  {
    const { f } = fakeFetch(() => json({ models: [{ name: 'qwen3.5:4b' }, { model: 'phi4-mini' }] }))
    const status = await checkAi(settings, f)
    check('installed model is ready', status.state === 'ready', status.state)
    check('both name shapes are read', status.models.join() === 'qwen3.5:4b,phi4-mini', status.models.join())
    check('ready message names the model', status.message.includes('qwen3.5:4b'))
    check('a timestamp is recorded', status.checkedAt > 0)
  }

  {
    const { f } = fakeFetch(() => json({ error: 'nope' }, 401))
    check('401 is unauthorised', (await checkAi(settings, f)).state === 'unauthorised')
  }

  {
    const { f } = fakeFetch(() => json({ error: 'boom' }, 500))
    check('5xx without a key is an error', (await checkAi(settings, f)).state === 'error')
    const withKey = await checkAi({ ...settings, apiKey: 'k', model: 'gpt-x' }, f)
    check('a keyed cloud endpoint is trusted', withKey.state === 'ready', withKey.state)
    check('cloud ready says the name is unverified', /not verified/i.test(withKey.message), withKey.message)
  }

  {
    const { f } = fakeFetch(() => new Response('not json', { status: 200 }))
    check('non-JSON answer is an error', (await checkAi(settings, f)).state === 'error')
  }

  console.log('\n[3] The request on the wire')

  {
    const { f, calls } = fakeFetch(() => json({ choices: [{ message: { content: '  Maintained lab PCs  ' } }] }))
    const text = await chat({ settings, system: 'sys', user: 'usr', fetchImpl: f })
    const body = JSON.parse(String(calls[0].init?.body)) as {
      model: string; stream: boolean; temperature: number; max_tokens: number
      messages: { role: string; content: string }[]
    }
    const headers = calls[0].init?.headers as Record<string, string>
    check('content is trimmed', text === 'Maintained lab PCs', text)
    check('POSTs to the chat endpoint', calls[0].url === 'http://127.0.0.1:11434/v1/chat/completions', calls[0].url)
    check('sends the configured model', body.model === settings.model)
    check('asks for a single answer', body.stream === false)
    check('system prompt goes first', body.messages[0].role === 'system' && body.messages[0].content === 'sys')
    check('the user turn follows', body.messages[1].role === 'user' && body.messages[1].content === 'usr')
    check('a local request carries no key', headers.authorization === undefined)
    check('temperature is set low', body.temperature <= 0.5)
    check('thinking is switched off for reasoning models', (body as { reasoning_effort?: string }).reasoning_effort === 'none', String((body as { reasoning_effort?: string }).reasoning_effort))
  }

  {
    const { f, calls } = fakeFetch(() => json({ choices: [{ message: { content: 'ok' } }] }))
    await chat({ settings: { ...settings, apiKey: 'sk-123' }, system: 's', user: 'u', fetchImpl: f })
    const headers = calls[0].init?.headers as Record<string, string>
    check('a key is sent as a bearer token', headers.authorization === 'Bearer sk-123', headers.authorization)
  }

  {
    const { f } = fakeFetch(() => json({ error: { message: 'model "qwen2.5:7b" not found, try pulling it first' } }, 404))
    const err = await catchError(() => chat({ settings, system: 's', user: 'u', fetchImpl: f }))
    check('a missing model is a no-model error', err?.kind === 'no-model', err?.kind)
    check('the pull command is in the message', err?.message.includes('ollama pull') === true, err?.message)
  }

  {
    const { f } = fakeFetch(() => json({ error: 'bad key' }, 401))
    const err = await catchError(() => chat({ settings, system: 's', user: 'u', fetchImpl: f }))
    check('401 on chat is unauthorised', err?.kind === 'unauthorised', err?.kind)
  }

  {
    const { f } = fakeFetch(() => json({ choices: [{ message: { content: '   ' } }] }))
    const err = await catchError(() => chat({ settings, system: 's', user: 'u', fetchImpl: f }))
    check('an empty answer is reported', err?.message.includes('empty') === true, err?.message)
  }

  {
    const { f } = fakeFetch(() => json(undefined, 200))
    const err = await catchError(() => chat({ settings, system: 's', user: 'u', fetchImpl: f }))
    check('a bodyless answer is an error, not a crash', err !== null, String(err))
  }

  {
    const { f } = fakeFetch(() => {
      throw new TypeError('Failed to fetch')
    })
    const err = await catchError(() => chat({ settings, system: 's', user: 'u', fetchImpl: f }))
    check('an unreachable server is offline', err?.kind === 'offline', err?.kind)
    check('offline message names the origin flag', err?.message.includes('OLLAMA_ORIGINS') === true, err?.message)
  }

  {
    const slow: AiFetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
      })
    const err = await catchError(() =>
      chat({ settings, system: 's', user: 'u', fetchImpl: slow, timeoutMs: 10 }),
    )
    check('a slow model times out', /No answer within/.test(err?.message ?? ''), err?.message)
    check('the timeout suggests a smaller model', /smaller model/.test(err?.message ?? ''), err?.message)
  }

  {
    const controller = new AbortController()
    controller.abort()
    const { f, calls } = fakeFetch(() => json({ choices: [] }))
    const err = await catchError(() =>
      chat({ settings, system: 's', user: 'u', fetchImpl: f, signal: controller.signal }),
    )
    check('an already-aborted call is cancelled without a request', err?.message === 'Cancelled.' && calls.length === 0, err?.message)
  }

  console.log('\n[4] Prompts')

  {
    const { system, user } = bulletPrompt('I maintain lab PCs', { role: 'IT Support', org: 'UNIMY', skills: ['Windows', 'DHCP'] })
    check('role is context, not a template', user.includes('IT Support'))
    check('employer is passed through', user.includes('UNIMY'))
    check('resume skills are offered', user.includes('Windows, DHCP'))
    check('the description is quoted in', user.includes('I maintain lab PCs'))
    check('the model is told to write 3', /Write the 3 bullets/i.test(user))
    check('system prompt forbids invention', /Never invent a number/.test(system))
    check('system prompt forbids first person', /No first person/.test(system))
    check('system prompt forbids markdown', /Plain text only/i.test(system))
    check('system prompt bans the cliché', /Responsible for/.test(system))
    check('length budget is stated', /10 to 24 words/.test(system))
  }

  {
    const { user } = bulletPrompt('   ')
    check('empty context adds no empty header', !user.includes('Context'))
  }

  {
    const long = `${'a'.repeat(1500)}`
    check('long input is clipped', clipInput(long).length <= 1201, String(clipInput(long).length))
    check('clipping is marked', clipInput(long).endsWith('…'))
    check('newlines collapse', clipInput('one\n\ntwo   three') === 'one two three')
  }

  {
    const { system, user } = polishPrompt('Reduced downtime by 6 hours a week')
    check('polish asks for rewrites', /Rewrite the given bullet 3 different ways/.test(system))
    check('polish carries the bullet', user.includes('Reduced downtime by 6 hours a week'))
    check('polish protects existing numbers', /Keep every number/i.test(user))
  }

  console.log('\n[5] Reading the model answer')

  {
    const raw = [
      '```text',
      '1. Maintained 40 lab PCs across two campuses',
      '2. - "Repaired hardware faults for staff and students"',
      '3. * Resolved 15 tickets a week on the IT helpdesk',
      '```',
    ].join('\n')
    const bullets = parseBullets(raw, 'I maintain 40 lab PCs, fix hardware and handle 15 helpdesk tickets a week')
    check('three bullets survive the fences and numbering', bullets.length === 3, String(bullets.length))
    check('list markers are gone', bullets[0].text === 'Maintained 40 lab PCs across two campuses', bullets[0].text)
    check('quotes and dashes are gone', bullets[1].text === 'Repaired hardware faults for staff and students', bullets[1].text)
    check('no invented numbers here', bullets.every((b) => b.invented.length === 0))
  }

  {
    const raw = 'Here are three bullets:\nDeployed a monitoring stack across three sites\nCut the ticket backlog by 40%'
    const bullets = parseBullets(raw, 'I deployed monitoring and looked after the ticket queue')
    check('the preamble is dropped', bullets.length === 2, String(bullets.length))
    check('an invented percentage is flagged', bullets[1].invented.join() === '40', bullets[1].invented.join())
    check('the flagged bullet still says why', /you did not give that number/.test(bullets[1].notes.join(' ')))
    check('the clean bullet has no notes', bullets[0].notes.length === 0, bullets[0].notes.join(' '))
  }

  {
    const bullets = parseBullets('Reduced downtime by 6 hours a week', 'we cut downtime by 6 hours a week')
    check('a number the user gave is allowed', bullets[0].invented.length === 0, bullets[0].invented.join())
  }

  {
    const bullets = parseBullets('Saved 1,200 hours of manual work', 'saved 1200 hours of manual work')
    check('1,200 equals 1200', bullets[0].invented.length === 0, bullets[0].invented.join())
    check('numbersIn normalises separators', numbersIn('1,200 and 3.5').join() === '1200,3.5', numbersIn('1,200 and 3.5').join())
    check('inventedNumbers compares sets', inventedNumbers('99 problems', 'no numbers here').join() === '99')
  }

  {
    const bullets = parseBullets('I maintain the lab PCs myself', 'maintain lab PCs')
    check('first person is flagged', bullets[0].notes.some((n) => /First person/.test(n)), bullets[0].notes.join(' '))
  }

  {
    const long = `Maintained ${Array.from({ length: 34 }, (_, i) => `word${i}`).join(' ')}`
    const bullets = parseBullets(long, 'maintain stuff')
    check('an over-long bullet is flagged', bullets[0].notes.some((n) => /Long \(/.test(n)), bullets[0].notes.join(' '))
  }

  {
    const bullets = parseBullets('Responsible for the lab network', 'lab network')
    check('the cliché opener is flagged', bullets[0].notes.some((n) => /Responsible for/.test(n)), bullets[0].notes.join(' '))
  }

  {
    const raw = 'Maintained lab PCs\nmaintained lab pcs\nMaintained lab PCs!'
    check('duplicates collapse', parseBullets(raw, 'lab PCs').length === 1, String(parseBullets(raw, 'lab PCs').length))
  }

  {
    check('fragments are ignored', parseBullets('Sure\nOK\nhi', 'x').length === 0)
    check('at most four suggestions', parseBullets(Array.from({ length: 9 }, (_, i) => `Maintained lab PC number ${i} for students`).join('\n'), 'x').length === 4)
    check('markdown bold is stripped', cleanLine('**Served 30 users**') === 'Served 30 users', cleanLine('**Served 30 users**'))
    check('labelled lines are stripped', cleanLine('Bullet 1: Served 30 users') === 'Served 30 users', cleanLine('Bullet 1: Served 30 users'))
  }

  console.log('\n[6] End to end through the client')

  {
    const { f, calls } = fakeFetch(() =>
      json({ choices: [{ message: { content: 'Maintained 40 lab PCs across two campuses\nRebuilt lab images before each semester\nResolved helpdesk tickets for staff and students' } }] }),
    )
    const bullets = await aiBullets('I keep the lab running, 40 PCs, imaging, tickets', { role: 'IT Support' }, { settings, fetchImpl: f })
    check('three suggestions come back', bullets.length === 3, String(bullets.length))
    check('the prompt carried the role', String(calls[0].init?.body).includes('IT Support'))
    check('the source numbers are not flagged', bullets[0].invented.length === 0, bullets[0].invented.join())
  }

  {
    const { f } = fakeFetch(() => json({ choices: [{ message: { content: 'I am sorry, I cannot help with that.' } }] }))
    const err = await catchError(() => aiBullets('do stuff', {}, { settings, fetchImpl: f }))
    check('a non-bullet answer is an error', err?.message.includes('not with bullets') === true, err?.message)
  }

  console.log('\n[7] The job ad')

  {
    const prompt = jobAdPrompt({ role: 'Frontend Engineer', level: 'Junior', company: 'Grab', skills: ['React', 'TypeScript'] })
    check('the title is in the prompt', prompt.user.includes('Frontend Engineer'))
    check('the level is in the prompt', prompt.user.includes('Junior'))
    check('the company is optional and used', prompt.user.includes('Grab'))
    check('own skills are offered, not claimed', prompt.user.includes('React, TypeScript'))
    check('the rules forbid markdown', /no markdown/.test(prompt.system), prompt.system.slice(0, 60))
    check('the rules ask for the two blocks', prompt.system.includes('What you will do') && prompt.system.includes('What we are looking for'))
    check('the rules forbid a salary', /Never name a salary/.test(prompt.system))
  }

  {
    const prompt = jobAdPrompt({ role: '  Data Analyst  ' })
    check('a missing level falls back to mid-level', prompt.user.includes('Level: Mid-level'), prompt.user)
    check('a blank company adds no company line', !prompt.user.includes('Company:'))
    check('no skills means no skills line', !prompt.user.includes('Skills this team'))
  }

  {
    const dirty = '```\n# Job description\n**About the role**\n- Build the thing\n* Ship it\n1. Test it\n\n\n\nWhat we are looking for\nReact experience\n```'
    const clean = cleanAd(dirty)
    check('fences go', !clean.includes('```'), clean)
    check('hash headings go', !clean.includes('#'), clean)
    check('bold goes', !clean.includes('**'), clean)
    check('bullet markers go', !clean.includes('- Build') && !clean.includes('* Ship') && !clean.includes('1. Test'), clean)
    check('the preamble line is dropped', !/Job description/.test(clean), clean)
    check('blank runs collapse', !/\n{3}/.test(clean), JSON.stringify(clean))
    check('the content survives', clean.includes('Build the thing') && clean.includes('What we are looking for'), clean)
  }

  {
    const err = await catchError(() => aiJobAd({ role: '   ' }, { settings, fetchImpl: fakeFetch(() => json({})).f }))
    check('a blank title is refused before any call', err?.message.includes('job title first') === true, err?.message)
  }

  {
    const ad = 'We are hiring a Junior Frontend Engineer to join the web team at Grab.\nWhat you will do\nBuild interfaces in React and TypeScript for the checkout flow.\nFix bugs reported by the support team and ship fixes weekly.\nWhat we are looking for\n2+ years of frontend work with React and TypeScript.\nComfort with Git, code review and reading other people\'s code.'
    const { f, calls } = fakeFetch(() => json({ choices: [{ message: { content: ad } }] }))
    const text = await aiJobAd({ role: 'Frontend Engineer', level: 'Junior', company: 'Grab' }, { settings, fetchImpl: f })
    check('the ad comes back as text', text.startsWith('We are hiring'), text.slice(0, 40))
    check('the request carried the level', String(calls[0].init?.body).includes('Junior'))
    check('the answer is not mistaken for bullets', !text.includes('1.'))
  }

  {
    const short = 'Frontend engineer wanted. Apply now.'
    const { f } = fakeFetch(() => json({ choices: [{ message: { content: short } }] }))
    const err = await catchError(() => aiJobAd({ role: 'Frontend Engineer' }, { settings, fetchImpl: f }))
    check('a stub answer is rejected', err?.message.includes('too short') === true, err?.message)
  }

  {
    const { f } = fakeFetch(() => json({ choices: [{ message: { content: '', reasoning: 'let me think about this role for a while' } }] }))
    const err = await catchError(() => chat({ settings, system: 's', user: 'u', fetchImpl: f }))
    check('a thinking-only answer explains itself', err?.message.includes('thinking') === true, err?.message)
  }

  console.log('\n[8] The error type')
  {
    const err = new AiError('no-model', 'pull it')
    check('kind is kept', err.kind === 'no-model')
    check('name is AiError', err.name === 'AiError')
    check('it is an Error', err instanceof Error)
  }

  console.log(`\n${checks - failures}/${checks} checks passed`)
  if (failures > 0) {
    console.log(`${failures} FAILURE(S)`)
    process.exit(1)
  }
}

void main()

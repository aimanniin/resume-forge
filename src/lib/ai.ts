/**
 * Local-AI client for the two writing helpers that need judgement rather than
 * rules: turning spoken English into bullets, and rewording a bullet that is
 * already there.
 *
 * It speaks the OpenAI chat-completions shape, which Ollama also serves on
 * 127.0.0.1:11434 — so the default configuration never leaves the machine, has
 * no account and needs no key. A cloud endpoint and key are allowed but are
 * never the default.
 *
 * Everything in this file is a decision plus at most one `fetch`: prompts, the
 * "never invent a number" guard and response cleaning all live here so that
 * `scripts/aitest.ts` can assert them without a model installed.
 */

import { BUZZWORDS,
  PRONOUN_RE, QUANTIFIED_RE, startsWithActionVerb, WEAK_OPENERS } from './ats'

export type AiFetch = (url: string, init?: RequestInit) => Promise<Response>

export interface AiSettings {
  enabled: boolean
  /** Ollama by default; any host with an OpenAI-shaped /v1/chat/completions works. */
  baseUrl: string
  model: string
  /** Empty for a local model. Stored in localStorage of this browser only. */
  apiKey: string
}

export const AI_DEFAULTS: AiSettings = {
  enabled: true,
  baseUrl: 'http://127.0.0.1:11434',
  model: 'qwen3.5:4b',
  apiKey: '',
}

/** Shown when the browser cannot reach the model server: Ollama blocks other origins. */
export const ORIGIN_HINT = 'OLLAMA_ORIGINS=http://127.0.0.1:5178 ollama serve'

export const MODEL_SUGGESTIONS = ['qwen3.5:4b', 'qwen3.5:9b', 'qwen2.5:7b', 'qwen2.5:3b']

export type AiState = 'ready' | 'no-model' | 'offline' | 'unauthorised' | 'error'

export interface AiStatus {
  state: AiState
  /** Models the server reports, in its own order. Empty when it cannot list them. */
  models: string[]
  /** One sentence for the UI. Always actionable when something is wrong. */
  message: string
  checkedAt: number
}

export class AiError extends Error {
  kind: Exclude<AiState, 'ready'>

  constructor(kind: Exclude<AiState, 'ready'>, message: string) {
    super(message)
    this.name = 'AiError'
    this.kind = kind
  }
}

/* ---------------------------------- urls --------------------------------- */

export function trimBase(baseUrl: string): string {
  const trimmed = (baseUrl || AI_DEFAULTS.baseUrl).trim().replace(/\/+$/, '')
  return trimmed || AI_DEFAULTS.baseUrl
}

/** `<base>/v1/chat/completions`, tolerating a base that already carries the path. */
export function chatUrl(baseUrl: string): string {
  const base = trimBase(baseUrl)
  if (/\/v1\/chat\/completions$/.test(base)) return base
  return `${base}/v1/chat/completions`
}

/** Ollama's native model list — the only way to know what is actually pulled. */
export function modelsUrl(baseUrl: string): string {
  return `${trimBase(baseUrl)}/api/tags`
}

export function modelInstalled(status: AiStatus | null, model: string): boolean {
  if (!status || status.models.length === 0) return true
  return status.models.includes(model)
}

/* ---------------------------------- probe -------------------------------- */

interface TagsBody {
  models?: { name?: string; model?: string }[]
}

/**
 * Asks the server what it has. `offline` and `no-model` are the two failures a
 * first-time user hits, so their messages carry the exact command to fix them.
 */
export async function checkAi(
  settings: AiSettings,
  fetchImpl: AiFetch = fetch as AiFetch,
): Promise<AiStatus> {
  const checkedAt = Date.now()
  const base = trimBase(settings.baseUrl)
  let res: Response
  try {
    res = await fetchImpl(modelsUrl(base), {
      method: 'GET',
      headers: settings.apiKey ? { authorization: `Bearer ${settings.apiKey}` } : undefined,
    })
  } catch {
    return {
      state: 'offline',
      models: [],
      message: `Nothing answered at ${base}. Start Ollama (${ORIGIN_HINT}) and check again.`,
      checkedAt,
    }
  }

  if (res.status === 401 || res.status === 403) {
    return {
      state: 'unauthorised',
      models: [],
      message: `The endpoint rejected the key. Check the API key in the AI settings.`,
      checkedAt,
    }
  }

  // Not an Ollama server (or an endpoint that hides its model list): a cloud
  // endpoint with a key can still be used, we just cannot verify the model name.
  if (!res.ok) {
    return settings.apiKey
      ? {
          state: 'ready',
          models: [],
          message: `Using ${settings.model} at ${base}. The model list is not readable, so the name is not verified.`,
          checkedAt,
        }
      : {
          state: 'error',
          models: [],
          message: `${base} did not return a model list (HTTP ${res.status}). A local Ollama server answers on port 11434.`,
          checkedAt,
        }
  }

  let body: TagsBody
  try {
    body = (await res.json()) as TagsBody
  } catch {
    return {
      state: 'error',
      models: [],
      message: `${base} answered but not with JSON. Check the address.`,
      checkedAt,
    }
  }

  const models = (body.models ?? [])
    .map((m) => m.name ?? m.model ?? '')
    .filter(Boolean)

  if (models.length === 0) {
    return {
      state: 'no-model',
      models,
      message: `The server is running but has no models yet. Run: ollama pull ${settings.model}`,
      checkedAt,
    }
  }

  if (!models.includes(settings.model)) {
    return {
      state: 'no-model',
      models,
      message: `${settings.model} is not installed. Pick one of: ${models.join(', ')} — or run: ollama pull ${settings.model}`,
      checkedAt,
    }
  }

  return {
    state: 'ready',
    models,
    message: `${settings.model} is ready on this machine.`,
    checkedAt,
  }
}

/* ---------------------------------- chat --------------------------------- */

export interface ChatOptions {
  settings: AiSettings
  system: string
  user: string
  temperature?: number
  maxTokens?: number
  signal?: AbortSignal
  fetchImpl?: AiFetch
  /** Milliseconds before the request is abandoned. A local 7B can be slow on CPU. */
  timeoutMs?: number
}

interface ChatBody {
  choices?: { message?: { content?: string; reasoning?: string; reasoning_content?: string } }[]
  error?: { message?: string } | string
}

/**
 * Reasoning models (Qwen 3.5 among them) spend the token budget thinking and
 * hand back an empty `content` unless asked not to. Every call here wants the
 * answer, not the working-out, so thinking is switched off on the wire.
 */
const REASONING_OFF = 'none'

/** One non-streaming completion. Throws AiError with a message fit for the panel. */
export async function chat(opts: ChatOptions): Promise<string> {
  const { settings } = opts
  const fetchImpl = opts.fetchImpl ?? (fetch as AiFetch)
  const timeoutMs = opts.timeoutMs ?? 120_000
  if (opts.signal?.aborted) throw new AiError('error', 'Cancelled.')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = () => controller.abort()
  opts.signal?.addEventListener('abort', onAbort)

  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (settings.apiKey.trim()) headers.authorization = `Bearer ${settings.apiKey.trim()}`

  try {
    const res = await fetchImpl(chatUrl(settings.baseUrl), {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: settings.model,
        stream: false,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 400,
        reasoning_effort: REASONING_OFF,
        messages: [
          { role: 'system', content: opts.system },
          { role: 'user', content: opts.user },
        ],
      }),
    })

    const text = await res.text()
    let body: ChatBody = {}
    try {
      body = text ? (JSON.parse(text) as ChatBody) : {}
    } catch {
      body = {}
    }

    if (!res.ok) {
      const detail =
        typeof body.error === 'string' ? body.error : body.error?.message ?? text.slice(0, 180)
      if (res.status === 401 || res.status === 403) {
        throw new AiError('unauthorised', `The endpoint rejected the key. ${detail}`.trim())
      }
      if (res.status === 404 || /not found|no such model|pull/i.test(detail)) {
        throw new AiError(
          'no-model',
          `${settings.model} is not available on this server. Run: ollama pull ${settings.model}`,
        )
      }
      throw new AiError('error', `The model server returned HTTP ${res.status}. ${detail}`.trim())
    }

    const message = body.choices?.[0]?.message
    const content = message?.content
    if (!content || !content.trim()) {
      const spentThinking = `${message?.reasoning ?? message?.reasoning_content ?? ''}`.trim().length > 0
      throw new AiError(
        'error',
        spentThinking
          ? 'The model used its whole answer on thinking and returned nothing. Try a model without a thinking mode.'
          : 'The model returned an empty answer. Try again, or shorten the description.',
      )
    }
    return content.trim()
  } catch (error) {
    if (error instanceof AiError) throw error
    if (controller.signal.aborted) {
      throw new AiError(
        'error',
        opts.signal?.aborted
          ? 'Cancelled.'
          : `No answer within ${Math.round(timeoutMs / 1000)}s. A smaller model answers faster.`,
      )
    }
    throw new AiError(
      'offline',
      `Could not reach ${trimBase(settings.baseUrl)}. If it is Ollama, allow this page: ${ORIGIN_HINT}`,
    )
  } finally {
    clearTimeout(timer)
    opts.signal?.removeEventListener('abort', onAbort)
  }
}

/* -------------------------------- prompts -------------------------------- */

export interface BulletContext {
  role?: string
  org?: string
  level?: string
  skills?: string[]
  /** Terms the target ad asks for — used to aim a bullet, never to justify a claim. */
  keywords?: string[]
  /** Bullets already on the same role, so the model does not repeat them. */
  siblings?: string[]
}

/** Local models need the constraints spelled out; every line here earns its place. */
const BULLET_RULES = [
  'You turn a plain description of work into resume bullets for an ATS parser.',
  'Follow every rule:',
  '1. Start each bullet with a strong past-tense action verb.',
  '2. One bullet per line, one sentence, 10 to 24 words.',
  '3. No first person: never write I, my, me, we, us or our.',
  '4. Never invent a number, tool, employer, client or outcome. Use only what the description says.',
  '5. If the description has no number, do not add one and do not claim an improvement.',
  '6. No "Responsible for", no "Helped with", no praise of yourself.',
  '7. Plain text only: no markdown, no dashes or bullet characters, no numbering, no quotation marks, no preamble.',
  '8. Write exactly 3 different bullets.',
].join('\n')

export function bulletSystemPrompt(): string {
  return BULLET_RULES
}

/** Keeps a pasted wall of text inside a small local model's context. */
export function clipInput(input: string, max = 1200): string {
  const text = input.trim().replace(/\s+/g, ' ')
  return text.length <= max ? text : `${text.slice(0, max).trimEnd()}…`
}

export function bulletPrompt(input: string, ctx: BulletContext = {}): { system: string; user: string } {
  const lines = ['What I did, in my own words:', clipInput(input)]
  const facts: string[] = []
  if (ctx.role?.trim()) facts.push(`Job title: ${ctx.role.trim()}`)
  if (ctx.org?.trim()) facts.push(`Employer: ${ctx.org.trim()}`)
  if (ctx.level?.trim()) facts.push(`Seniority: ${ctx.level.trim()}`)
  if (ctx.skills?.length) facts.push(`Skills already on my resume: ${ctx.skills.slice(0, 8).join(', ')}`)
  if (ctx.keywords?.length) {
    facts.push(
      `The job ad asks for: ${ctx.keywords.slice(0, 8).join(', ')}. Use one of these only if the description below already shows that work.`,
    )
  }
  if (ctx.siblings?.length) {
    facts.push(`Already on this role (say something new):\n${ctx.siblings.slice(0, 5).map((s) => `- ${s}`).join('\n')}`)
  }

  return {
    system: BULLET_RULES,
    user: [
      ...(facts.length ? [`Context (do not repeat it verbatim):\n${facts.join('\n')}`, ''] : []),
      ...lines,
      '',
      'Write the 3 bullets now, one per line.',
    ].join('\n'),
  }
}

export function polishPrompt(bullet: string, ctx: BulletContext = {}): { system: string; user: string } {
  return {
    system: BULLET_RULES.replace('Write exactly 3 different bullets.', 'Rewrite the given bullet 3 different ways.'),
    user: [
      ...(ctx.role?.trim() ? [`Job title: ${ctx.role.trim()}`] : []),
      'The bullet to rewrite:',
      clipInput(bullet),
      '',
      'Keep every number and fact that is already there. Write 3 rewrites now, one per line.',
    ].join('\n'),
  }
}

/** Prompt → model → suggestions, in one step so the panel stays thin. */
export async function aiBullets(
  input: string,
  ctx: BulletContext = {},
  opts: { settings: AiSettings; fetchImpl?: AiFetch; signal?: AbortSignal; timeoutMs?: number },
): Promise<AiBullet[]> {
  const { system, user } = bulletPrompt(input, ctx)
  const source = clipInput(input)
  const raw = await chat({ ...opts, system, user })
  let bullets = parseBullets(raw, source)

  /*
   * Grade what came back before it reaches the page. A bullet that names a
   * number the user never typed, or drifts into first person, is not offered;
   * if that empties the list the model gets one more try with the reason.
   */
  const graded = bullets.filter((b) => gradeBullet(b.text, source, ctx.keywords).fails.length === 0)
  if (graded.length && graded.length < bullets.length) bullets = graded
  if (!graded.length && bullets.length) {
    const reason = bullets
      .flatMap((b) => gradeBullet(b.text, source, ctx.keywords).fails.map((f) => `${b.text.slice(0, 40)}… — ${f}`))
      .slice(0, 3)
      .join('\n')
    const retry = await chat({
      ...opts,
      system,
      user: `${user}\n\nThe last attempt was rejected: ${reason}\nFix those problems and write 3 bullets again, one per line.`,
    })
    bullets = parseBullets(retry, source)
  }
  if (bullets.length === 0) {
    throw new AiError('error', 'The model answered, but not with bullets. Try rephrasing your description as one sentence.')
  }
  return bullets
}

/* -------------------------------- job ad --------------------------------- */

/**
 * The seniority an employer would advertise. Kept short and in ad words, because
 * the level changes the duties, the years and the verbs the model reaches for.
 */
export const JOB_LEVELS = ['Intern', 'Junior', 'Mid-level', 'Senior', 'Lead', 'Principal'] as const

export type JobLevel = (typeof JOB_LEVELS)[number]

const JOB_AD_RULES = [
  'You write the job advertisement an employer publishes to fill one role.',
  'Follow every rule:',
  '1. Plain text only: no markdown, no #, no asterisks, no bullet characters, no preamble, no closing question.',
  '2. First line: one sentence on the role and the team it sits in.',
  '3. Then a line reading "What you will do", followed by 4 to 6 duties, one per line, each starting with a verb.',
  '4. Then a line reading "What we are looking for", followed by 4 to 6 requirements, one per line.',
  '5. Name the tools, platforms and practices a real ad for this role at this level lists — only ones the role genuinely implies.',
  '6. Say the experience the level implies in the words an ad uses, e.g. "2+ years" for junior, "3-5 years" for mid-level, "5+ years" for senior.',
  '7. Never mention a candidate, a resume, or that this was written by a machine. Never name a salary.',
  '8. 140 to 220 words in total.',
].join('\n')

export interface JobAdInput {
  role: string
  level?: string
  company?: string
  /** Skills from the candidate's own resume, offered as a hint, never as a claim. */
  skills?: string[]
}

export function jobAdPrompt(input: JobAdInput): { system: string; user: string } {
  const facts = [`Role: ${input.role.trim()}`, `Level: ${(input.level || 'Mid-level').trim()}`]
  if (input.company?.trim()) facts.push(`Company: ${input.company.trim()}`)
  if (input.skills?.length) {
    facts.push(`Skills this team plausibly uses, taken from my own resume: ${input.skills.slice(0, 10).join(', ')}`)
  }
  return {
    system: JOB_AD_RULES,
    user: [...facts, '', 'Write the job ad now, as plain text.'].join('\n'),
  }
}

/** A model's "here is the ad" opener is not part of the ad. */
const AD_PREAMBLE = /^(here is|here's|sure|certainly|okay|ok|below|absolutely|of course|job description|job ad|job advert|job posting|advertisement|title:)/i

/** Ads come back with headings dressed in markdown; the ATS parser wants plain lines. */
export function cleanAd(raw: string): string {
  const lines = raw
    .replace(/```[a-z]*/gi, '')
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*#{1,6}\s*/, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/^\s*(?:[-*•·–—]|\d+[.)])\s+/, '')
        .replace(/[ \t]+$/, '')
        .trim(),
    )

  // The opener can sit after a stripped fence, so look for the first real line.
  const first = lines.findIndex((line) => line !== '')
  if (first >= 0 && lines[first].length < 80 && AD_PREAMBLE.test(lines[first])) lines.splice(first, 1)

  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function aiJobAd(
  input: JobAdInput,
  opts: { settings: AiSettings; fetchImpl?: AiFetch; signal?: AbortSignal; timeoutMs?: number },
): Promise<string> {
  if (!input.role.trim()) {
    throw new AiError('error', 'Add the job title first — the ad is written for that role.')
  }
  const { system, user } = jobAdPrompt(input)
  const raw = await chat({ ...opts, system, user, temperature: 0.55, maxTokens: 700 })
  const text = cleanAd(raw)
  if (text.split(/\s+/).filter(Boolean).length < 40) {
    throw new AiError('error', 'That answer was too short to be a job ad. Try again, or add the level.')
  }
  return text
}

/* -------------------------------- parsing -------------------------------- */

export interface AiBullet {
  text: string
  /** Numbers the model made up — the resume's own guard against invented metrics. */
  invented: string[]
  /** Non-fatal issues shown next to the suggestion. */
  notes: string[]
}

const PREAMBLE = /^(here|sure|certainly|okay|ok|below|absolutely|of course|these are|the following)\b/i

/** Model apologies and self-reference — never a bullet, always a failed answer. */
const REFUSAL = /^(?:i'm sorry|i am sorry|sorry,|i cannot|i can't|i am unable|as an ai|as a language model|unfortunately,)/i

/** Strips fences, list markers, numbering, quotes and stray labels from one line. */
export function cleanLine(line: string): string {
  let text = line.trim()
  text = text.replace(/^```[a-z]*/i, '').replace(/```$/, '')
  // A model often nests markers: "2. - "Repaired …"" — strip until stable.
  for (let i = 0; i < 3; i++) {
    const next = text.replace(/^(?:[-*•·–—]|\d+[.)])\s+/, '')
    if (next === text) break
    text = next
  }
  text = text.replace(/^\*\*|\*\*$/g, '')
  text = text.replace(/^(?:bullet|rewrite)\s*\d*\s*[:\-]\s*/i, '')
  text = text.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
  text = text.replace(/\s+/g, ' ').trim()
  return text
}

/** Every number in a string, normalised so "1,200" and "1200" compare equal. */
export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, ''))
}

export function inventedNumbers(text: string, source: string): string[] {
  const given = new Set(numbersIn(source))
  return [...new Set(numbersIn(text))].filter((n) => !given.has(n))
}

const FIRST_PERSON = /\b(I|I'm|I've|my|me|we|we're|our|us)\b/

/**
 * Turns a model answer into suggestions we are willing to show. A line that
 * carries a number the description never mentioned is kept but flagged: dropping
 * it silently would hide the one failure that matters on a resume.
 */
export function parseBullets(raw: string, source: string): AiBullet[] {
  const seen = new Set<string>()
  const out: AiBullet[] = []

  for (const line of raw.split(/\r?\n/)) {
    const text = cleanLine(line)
    if (!text || text.length < 12) continue
    if (PREAMBLE.test(text) && text.length < 60) continue
    if (REFUSAL.test(text)) continue
    if (/^(?:here are|these are)\b/i.test(text)) continue
    if (/[:]$/.test(text) && text.split(' ').length < 8) continue
    if (!/[a-z]/i.test(text)) continue

    const key = text.toLowerCase().replace(/[^a-z0-9 ]/g, '')
    if (seen.has(key)) continue
    seen.add(key)

    const invented = inventedNumbers(text, source)
    const words = text.split(/\s+/).length
    const notes: string[] = []
    if (invented.length) {
      notes.push(`Uses ${invented.join(', ')} — you did not give that number. Fix it or delete the bullet.`)
    }
    if (FIRST_PERSON.test(text)) notes.push('First person — remove I / my / we.')
    if (words > 30) notes.push(`Long (${words} words) — aim for 24 or fewer.`)
    if (/^responsible for\b/i.test(text)) notes.push('Starts with "Responsible for" — lead with a verb.')

    out.push({ text, invented, notes })
    if (out.length >= 4) break
  }

  return out
}

/* ------------------------------ the repairer ------------------------------ */

/**
 * The repairer is the one place the model is asked to improve a bullet that is
 * already on the page. It is held to the same rules the score uses, and its
 * answer is *graded* rather than trusted: `gradeBullet` scores each rewrite
 * against the checks that cost points, an invented number or a first-person
 * pronoun disqualifies a line outright, and a failed round is sent back to the
 * model once with the exact reasons.
 */

export interface RepairContext {
  role?: string
  org?: string
  level?: string
  /** Terms the job ad asks for. */
  keywords?: string[]
  /** The other bullets on the same entry, so a rewrite does not repeat them. */
  siblings?: string[]
  /** What the check said was wrong. */
  problems?: string[]
  /** Facts the user just supplied (a number, a scale). Used verbatim, and allowed through the guard. */
  facts?: string
}

const REPAIR_RULES = [
  'You repair one resume bullet so that it passes an applicant tracking system check.',
  'You are given the bullet, why it failed, and the terms the job ad asks for. Rewrite the bullet.',
  'Rules you must satisfy:',
  '1. Start with a strong past-tense action verb.',
  '2. One sentence, 10 to 24 words.',
  '3. No first person: never I, my, me, we, us, our.',
  '4. Keep every number, tool and employer that is already in the bullet. Never add a number, tool, client or outcome that is not already there.',
  '5. No "Responsible for", no "Helped with", no buzzwords: results-driven, team player, detail-oriented, go-getter, passionate, dynamic.',
  '6. Say what the person did and what changed, in that order.',
  '7. Plain text, one line: no markdown, no quotes, no numbering, no preamble.',
  '8. Answer with exactly 3 rewrites, one per line.',
].join('\n')

const REPAIR_SUMMARY_RULES = [
  'You repair a resume summary so that it passes an applicant tracking system check.',
  'You are given the summary, why it failed, and the terms the job ad asks for. Rewrite the summary.',
  'Rules you must satisfy:',
  '1. Two to three sentences, 180 to 420 characters, one paragraph on a single line.',
  '2. No first person: never I, my, me, we, us, our.',
  '3. Use only the job titles, tools and numbers already present in the summary or in the roles given to you. Never add a number, employer or outcome that is not there.',
  '4. No buzzwords: results-driven, team player, detail-oriented, go-getter, passionate, dynamic.',
  '5. Plain text: no markdown, no quotes, no labels, no preamble.',
  '6. Answer with exactly 3 rewrites, one per line.',
].join('\n')

export function repairPrompt(
  text: string, ctx: RepairContext = {}, kind: 'bullet' | 'summary' = 'bullet',
): { system: string; user: string } {
  const facts: string[] = []
  if (ctx.role?.trim()) facts.push(`Job title applied for: ${ctx.role.trim()}`)
  if (ctx.level?.trim()) facts.push(`Level: ${ctx.level.trim()}`)
  if (ctx.org?.trim()) facts.push(`Employer on the entry: ${ctx.org.trim()}`)
  if (ctx.keywords?.length) {
    facts.push(`Terms the job ad asks for (use one only if this bullet already supports it): ${ctx.keywords.slice(0, 10).join(', ')}`)
  }
  if (ctx.siblings?.length) {
    facts.push(`Other bullets on the same role (do not repeat them):\n${ctx.siblings.slice(0, 5).map((s) => `- ${s}`).join('\n')}`)
  }
  if (ctx.problems?.length) facts.push(`Why it failed the check:\n${ctx.problems.map((p) => `- ${p}`).join('\n')}`)
  if (ctx.facts?.trim()) {
    facts.push(
      `What the user just told you (use these figures exactly, and invent no others):\n${ctx.facts.trim().slice(0, 300)}`,
    )
  }

  return {
    system: kind === 'bullet' ? REPAIR_RULES : REPAIR_SUMMARY_RULES,
    user: [
      ...(facts.length ? [`Context:\n${facts.join('\n')}`, ''] : []),
      kind === 'bullet' ? 'The bullet:' : 'The summary:',
      clipInput(text),
      '',
      'Write the 3 rewrites now, one per line.',
    ].join('\n'),
  }
}

export interface RepairPick {
  text: string
  score: number
  /** Reasons this line loses points; empty means it clears every check. */
  fails: string[]
}

/** Clean, de-duplicated candidate lines from a model answer. */
export function repairLines(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of raw.split(/\r?\n/)) {
    const text = cleanLine(line)
    if (!text || text.length < 20) continue
    if (PREAMBLE.test(text) && text.length < 60) continue
    if (REFUSAL.test(text)) continue
    if (/[:]$/.test(text) && text.split(/\s+/).length < 8) continue
    if (!/[a-z]/i.test(text)) continue
    const key = text.toLowerCase().replace(/[^a-z0-9 ]/g, '')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(text)
    if (out.length >= 4) break
  }
  return out
}

/**
 * Scores one rewrite against the checks the ATS charges points for. A number
 * the original never had is disqualifying — the whole promise of the app is
 * that nothing it writes can be traced to a line the user typed.
 */
export function gradeBullet(text: string, source: string, keywords: string[] = []): RepairPick {
  const fails: string[] = []
  const invented = inventedNumbers(text, source)
  if (invented.length) {
    return { text, score: -100, fails: [`adds ${invented.join(', ')} which you never gave`] }
  }

  let score = 10
  const words = text.split(/\s+/).filter(Boolean).length
  if (!startsWithActionVerb(text)) {
    fails.push('does not start with an action verb')
    score -= 4
  }
  if (PRONOUN_RE.test(text)) {
    fails.push('uses first person')
    score -= 4
  }
  if (words > 26 || words < 8) {
    fails.push(`is ${words} words, outside 10–24`)
    score -= 2
  }
  const given = new Set(numbersIn(source))
  if (given.size && ![...given].every((n) => numbersIn(text).includes(n))) {
    fails.push('drops a number that was already there')
    score -= 3
  }
  if (!given.size && QUANTIFIED_RE.test(text)) {
    // The source had no number and the rewrite has none either: neutral, but a
    // bullet that keeps its metric is worth more, so this branch only guards
    // against model-authored numbers (already caught above).
    score += 0
  }
  const lowered = text.toLowerCase()
  if (BUZZWORDS.some((w) => lowered.includes(w))) {
    fails.push('keeps a buzzword')
    score -= 2
  }
  if (WEAK_OPENERS.some((w) => lowered.includes(w))) {
    fails.push('still sounds like a duty')
    score -= 2
  }
  if (text.length > 300) {
    fails.push('is too long for one line')
    score -= 2
  }
  const gained = keywords.filter(
    (k) => k.length > 2 && lowered.includes(k.toLowerCase()) && !source.toLowerCase().includes(k.toLowerCase()),
  )
  score += Math.min(4, gained.length * 2)
  if (given.size && QUANTIFIED_RE.test(text)) score += 1

  return { text, score, fails }
}

/** Highest-scoring line that carries no disqualifying failure. */
export function pickBest(candidates: string[], source: string, keywords: string[] = []): RepairPick | null {
  const graded = candidates
    .map((text) => gradeBullet(text, source, keywords))
    .filter((pick) => !pick.fails.some((f) => f.startsWith('adds ')))
    .sort((a, b) => b.score - a.score)
  return graded[0] ?? null
}

export interface RepairResult {
  text: string
  /** 1 when the first answer was good enough. */
  attempts: number
  /** Anything still imperfect, shown to the user rather than hidden. */
  fails: string[]
}

/**
 * Ask, grade, and — when every rewrite still breaks a soft rule — ask again and
 * name the failure. One retry is the price/quality point on a 4B local model.
 */
export async function aiRepair(
  text: string,
  ctx: RepairContext,
  opts: { settings: AiSettings; fetchImpl?: AiFetch; signal?: AbortSignal; timeoutMs?: number; kind?: 'bullet' | 'summary' },
): Promise<RepairResult> {
  const kind = opts.kind ?? 'bullet'
  const source = clipInput(text)
  const guard = ctx.facts ? `${source} ${ctx.facts.slice(0, 200)}` : source
  const { system, user } = repairPrompt(text, ctx, kind)
  const first = await chat({ ...opts, system, user })
  const best = pickBest(repairLines(first), guard, ctx.keywords)
  if (best && best.fails.length === 0) return { text: best.text, attempts: 1, fails: [] }

  const reason = best ? best.fails.join('; ') : 'no usable line came back'
  const second = await chat({
    ...opts,
    system,
    user: `${user}\n\nYour last answer was rejected: ${reason}. Answer again with 3 rewrites that fix that.`,
  })
  const retry = pickBest(repairLines(second), guard, ctx.keywords)
  const winner = retry && (!best || retry.score > best.score) ? retry : best
  if (!winner) throw new AiError('error', 'The model answered, but not with a usable rewrite. Try again, or fix the bullet by hand.')
  return { text: winner.text, attempts: 2, fails: winner.fails }
}

/** One question whose answer would give a bullet a number it can honestly show. */
export async function aiQuestion(
  text: string,
  ctx: RepairContext = {},
  opts: { settings: AiSettings; fetchImpl?: AiFetch; signal?: AbortSignal; timeoutMs?: number } = { settings: AI_DEFAULTS },
): Promise<string> {
  const role = ctx.role?.trim()
  const raw = await chat({
    ...opts,
    system: [
      'You ask one question at a time, and nothing else.',
      'The user wrote a resume line with no measurable result. Ask for the single fact that would let that line show a number.',
      'Ask for one number: how many, how much, how long, how often, or by how much.',
      'Ask about what they actually did. Never suggest a figure, never guess, never ask two things.',
      'One sentence, under 14 words, ends with a question mark, second person.',
      ...(role ? [`The role applied for is ${role}.`] : []),
    ].join('\n'),
    user: `The line:\n${clipInput(text)}\n\nAsk the question now.`,
  })
  const line = cleanLine(raw).replace(/^[-•*\d.\s]+/, '')
  const question = (line.match(/^[^?]{8,90}\?/) ?? [])[0]
  if (!question) throw new AiError('error', 'The model answered, but not with a question. Try again.')
  return question.trim()
}

/* ------------------------------- the advice ------------------------------ */

export interface Advice {
  area: string
  fix: string
  /** The words from the resume this advice is about; empty when it quoted nothing. */
  quote?: string
}

export interface AdviceInput {
  score: number
  role?: string
  /** The ranked repair list, already in plain words. */
  plan: string[]
  /** Terms the ad asks for that the resume never uses. */
  missing?: string[]
  /** Terms both sides use. */
  matched?: string[]
  /** The resume itself, flattened to plain text, so the advice can quote it. */
  body?: string
  /** The ranked repairs. The model writes one instruction per item; the label and text come from here. */
  items?: AdviceItem[]
}

export interface AdviceItem {
  /** What kind of problem: Numbers, Wording, Structure, Keywords, Summary. */
  label: string
  /** The line on the resume this is about. */
  text: string
  /** Points it is worth, measured by re-scoring. */
  gain: number
}

const ADVICE_RULES = [
  'You are an ATS reviewer reading a resume before an employer sees it.',
  'You are given the score, the target role, what the automated checks flagged, and the job-ad terms matched or missing.',
  'You are given numbered items, already ordered by how much they cost. Write one instruction for each, in that order.',
  'Do not skip an item, do not add items, do not reorder.',
  'Bullets are where the evidence lives: never advise removing a tool, a technology or a number from a bullet. Fix how it is said, or add what is missing.',
  'The instruction is under 20 words, names the concrete thing to write, and must not ask for anything the resume cannot prove.',
  'Give the instruction only. Do not restate the resume line, and do not invent an area name.',
  'Never suggest inventing a metric, a tool, an employer or a title.',
  'Do not repeat the shape of these instructions back as advice. Advise this resume only.',
  'Format each line exactly as: 1: instruction',
  'Plain text, one per line, no preamble, no closing sentence.',
].join('\n')

export function advicePrompt(input: AdviceInput): { system: string; user: string } {
  return {
    system: ADVICE_RULES,
    user: [
      `Score: ${input.score}/100`,
      input.role?.trim() ? `Target role: ${input.role.trim()}` : '',
      input.matched?.length ? `Job-ad terms already used: ${input.matched.slice(0, 12).join(', ')}` : '',
      input.missing?.length ? `Job-ad terms missing: ${input.missing.slice(0, 12).join(', ')}` : '',
      'The resume, as the parser reads it:',
      (input.body ?? '').slice(0, 1600) || '(no text given)',
      '',
      'What the checks flagged, worst first:',
      ...(input.items ?? []).slice(0, 6).map((it, i) => `${i + 1}. [${it.label}, ${it.gain > 0 ? '+' : ''}${it.gain} pts] ${it.text}`),
      ...(input.items?.length ? [] : input.plan.slice(0, 10).map((p) => `- ${p}`)),
      '',
      'Write one instruction for each item above, numbered 1, 2, 3 in the same order.',
    ].filter(Boolean).join('\n'),
  }
}

/** Lenient on shape, strict on content: a line without "area: fix" is dropped. */
export function parseAdvice(raw: string, items: AdviceItem[] = []): Advice[] {
  const out: Advice[] = []
  const seen = new Set<number>()
  for (const line of raw.split(/\r?\n/)) {
    const first = cleanLine(line)
    if (!first || REFUSAL.test(first)) continue
    const numbered = /^(?:item\s*)?(\d{1,2})\s*[.):–-]\s*(.{8,})/i.exec(first)
    if (numbered && items.length) {
      const idx = Number(numbered[1]) - 1
      const item = items[idx]
      if (!item || seen.has(idx)) continue
      seen.add(idx)
      const fix = numbered[2].replace(/^[\s"']+|[\s"']+$/g, '').replace(/\.$/, '')
      out.push({ area: item.label, fix, quote: item.text })
      if (out.length >= 3) break
      continue
    }
    /* Older shape, for a model that ignores the numbering: "Area: instruction". */
    const text = first.replace(/^\d+[.)]\s*/, '')
    const match = /^([A-Za-z][A-Za-z /&-]{1,28}):\s*(.{12,})/.exec(text)
    if (!match) continue
    const area = match[1].trim()
    const fix = match[2].trim().replace(/\.$/, '')
    const quoted = /[""']([^""']{4,})[""']/.exec(fix)
    const key = `${area.toLowerCase()}|${(quoted?.[1] ?? '').toLowerCase()}`
    if (out.some((a) => `${a.area.toLowerCase()}|${(a.quote ?? '').toLowerCase()}` === key)) continue
    out.push({ area, fix: fix.replace(/\s*[—–-]\s*[""'][^""']{4,}[""'].*$/, '').trim(), quote: quoted?.[1] })
    if (out.length >= 3) break
  }
  return out
}

export async function aiAdvice(
  input: AdviceInput,
  opts: { settings: AiSettings; fetchImpl?: AiFetch; signal?: AbortSignal; timeoutMs?: number },
): Promise<Advice[]> {
  const { system, user } = advicePrompt(input)
  const items = input.items ?? []
  const raw = await chat({ ...opts, system, user })
  let advice = parseAdvice(raw, items)

  /* Numbered answers are already anchored to a resume line — nothing to check. */
  if (items.length && advice.length) return advice.slice(0, 3)

  /*
   * Advice has to point at something that is actually on the resume. A line
   * whose quote is not in the text is the model freelancing, so it is dropped
   * — and if that empties the list the model gets one more try with the reason.
   */
  const body = (input.body ?? '').toLowerCase()
  const grounded = (list: Advice[]) =>
    list.filter((a) => (a.quote ?? '').trim().length >= 4 && body.includes(a.quote!.trim().toLowerCase().slice(0, 60)))

  let kept = grounded(advice)
  if (!kept.length && advice.length) {
    const retry = await chat({
      ...opts,
      system,
      user: `${user}\n\nYour last answer did not quote the resume, so it was thrown away. Quote the exact words from the resume for each line.`,
    })
    advice = parseAdvice(retry, items)
    kept = grounded(advice)
  }
  const final = kept.length ? kept : advice.filter((a) => !a.quote)
  if (!final.length) throw new AiError('error', 'The model answered, but not in the form asked for. Try again.')
  return final.slice(0, 3)
}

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
  skills?: string[]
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
  if (ctx.skills?.length) facts.push(`Skills already on my resume: ${ctx.skills.slice(0, 8).join(', ')}`)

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
  const raw = await chat({ ...opts, system, user })
  const bullets = parseBullets(raw, clipInput(input))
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

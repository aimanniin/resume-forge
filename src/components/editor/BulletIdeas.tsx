import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, Lightbulb, Plus, RefreshCw, Sparkles, Wand2, Wrench, X } from 'lucide-react'
import type { Entry } from '../../types'
import {
  BULLET_RULES, METRIC_KINDS, RESULT_CHOICES, TAG_LABEL, WIZARD_EXAMPLES, WIZARD_VERBS,
  composeBullet, detectFamily, suggestIdeas, type IdeaFamily, type IdeaTag, type ResultKind,
} from '../../lib/ideas'
import { rewriteBullets, insertMetric, type RewriteResult } from '../../lib/rewrite'
import { rankedSkills } from '../../lib/write'
import { analyseResume } from '../../lib/ats'
import type { BulletContext } from '../../lib/ai'
import { AiRephrase, AiSettings } from './LocalAi'
import { useStore } from '../../store/useStore'
import { cx } from '../../lib/utils'

const TAGS: (IdeaTag | 'all')[] = ['all', 'impact', 'ownership', 'quality', 'team']

const FAMILY_LABEL: Record<string, string> = {
  engineering: 'engineering roles',
  data: 'data roles',
  design: 'design roles',
  product: 'product roles',
  teaching: 'teaching roles',
  admin: 'operations roles',
  sales: 'sales and marketing roles',
  support: 'support roles',
  finance: 'finance roles',
  starter: 'a first role',
  generic: 'this kind of role',
}

type Tab = 'ideas' | 'build' | 'rephrase'

export type BulletTab = Tab

const TABS: { id: Tab; label: string }[] = [
  { id: 'ideas', label: 'Examples' },
  { id: 'build', label: 'Build one' },
  { id: 'rephrase', label: 'Rephrase' },
]

const TAB_HINT: Record<Tab, string> = {
  ideas: 'Ready-made shapes. Anything in [brackets] is yours to replace.',
  build: 'Three short answers become one grammatical bullet.',
  rephrase: 'Type it how you would say it — the grammar and word order get fixed.',
}

/**
 * "I have no idea what to put" — solved three ways: examples shaped for the role
 * in front of you, a three-step builder, and a rewriter that turns a spoken
 * sentence into an ATS-shaped bullet without inventing anything.
 */
export function BulletIdeas({
  sectionId,
  entry,
  onClose,
  initialTab = 'ideas',
}: {
  sectionId: string
  entry: Entry
  onClose: () => void
  initialTab?: Tab
}) {
  const resume = useStore((s) => s.active())
  const [tab, setTab] = useState<Tab>(initialTab)
  const [tag, setTag] = useState<IdeaTag | 'all'>('all')
  const [seed, setSeed] = useState(0)
  const [added, setAdded] = useState<string | null>(null)

  const skills = useMemo(() => rankedSkills(resume, 6), [resume])
  const family = useMemo(() => detectFamily(entry.title), [entry.title])
  const ideas = useMemo(
    () => suggestIdeas({ title: entry.title, org: entry.organization, skills, tag, seed }),
    [entry.title, entry.organization, skills, tag, seed],
  )

  const add = (text: string) => {
    if (!text.trim()) return
    const store = useStore.getState()
    const live = store
      .active()
      .sections.find((s) => s.id === sectionId)
      ?.entries.find((e) => e.id === entry.id)
    const bullets = live?.bullets ?? []
    const emptyAt = bullets.findIndex((b) => !b.trim())
    if (emptyAt >= 0) {
      store.patchBullet(sectionId, entry.id, emptyAt, text.trim())
    } else {
      store.addBullet(sectionId, entry.id)
      store.patchBullet(sectionId, entry.id, bullets.length, text.trim())
    }
    setAdded(text.trim())
  }

  return (
    <div className="rounded-xl border border-blue-900/40 bg-blue-950/10 p-2.5">
      <div className="mb-1.5 flex items-center gap-1.5">
        <Lightbulb className="h-3.5 w-3.5 text-blue-400" />
        <span className="flex-1 text-[11.5px] font-semibold text-blue-200">Ideas for this role</span>
        <button type="button" className="rf-icon-btn" onClick={onClose} title="Close ideas">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mb-1.5 flex gap-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cx(
              'rounded-md border px-2 py-1 text-[11px] transition',
              tab === t.id
                ? 'border-blue-600/60 bg-blue-600/20 text-blue-100'
                : 'border-ink-800 bg-ink-900/60 text-ink-400 hover:border-ink-700',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p className="mb-2 text-[10.5px] leading-relaxed text-ink-500">
        {tab === 'ideas' && (
          entry.title || entry.organization
            ? <>Examples for {FAMILY_LABEL[family] ?? 'this role'}. <span className="text-blue-300/90">[Brackets]</span> are yours to replace — the score flags bullets with no number.</>
            : <>Add the job title first and the examples get sharper. Meanwhile, here is what a strong entry looks like.</>
        )}
        {tab !== 'ideas' && TAB_HINT[tab]}
      </p>

      {tab === 'ideas' && (
        <>
          <div className="mb-1.5 flex flex-wrap items-center gap-1">
            {TAGS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTag(item)}
                className={cx(
                  'rounded-full border px-2 py-0.5 text-[10.5px] transition',
                  tag === item
                    ? 'border-blue-700/60 bg-blue-600/15 text-blue-200'
                    : 'border-ink-800 text-ink-500 hover:border-ink-700 hover:text-ink-300',
                )}
              >
                {item === 'all' ? 'All' : TAG_LABEL[item]}
              </button>
            ))}
            <button
              type="button"
              className="rf-btn ml-auto px-1.5 py-0.5 text-[10.5px]"
              onClick={() => setSeed((s) => s + 1)}
              title="More examples"
            >
              <RefreshCw className="h-3 w-3" /> Shuffle
            </button>
          </div>

          <div className="space-y-1">
            {ideas.length === 0 && (
              <p className="rounded-lg border border-ink-800 bg-ink-950/60 px-2.5 py-2 text-[11px] text-ink-400">
                Nothing in this category — try All.
              </p>
            )}
            {ideas.map((idea) => (
              <div key={idea.id} className="group rounded-lg border border-ink-800 bg-ink-950/60 px-2 py-1.5">
                <div className="flex items-start gap-1.5">
                  <p className="flex-1 text-[11.5px] leading-relaxed text-ink-300">{idea.text}</p>
                  <button
                    type="button"
                    onClick={() => add(idea.text)}
                    className="rf-btn rf-btn-primary flex-none px-1.5 py-0.5 text-[10.5px] opacity-0 transition group-hover:opacity-100 focus:opacity-100"
                    title="Add this bullet"
                  >
                    <Plus className="h-3 w-3" /> Add
                  </button>
                </div>
                <p className="mt-0.5 text-[10px] leading-relaxed text-ink-600">{idea.why}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'build' && <BuildOne family={family} onAdd={add} />}
      {tab === 'rephrase' && (
        <Rephrase
          onAdd={add}
          context={{
            role: entry.title,
            org: entry.organization,
            level: resume.target.level,
            skills,
            keywords: analyseResume(resume).keywords.required.slice(0, 8).map((k) => k.term),
            siblings: entry.bullets.filter((b) => b.trim()),
          }}
        />
      )}

      {added && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-emerald-900/40 bg-emerald-950/20 px-2 py-1.5">
          <Check className="h-3 w-3 flex-none text-emerald-400" />
          <span className="flex-1 truncate text-[10.5px] text-emerald-200/80">Added — edit it above.</span>
          <button type="button" className="rf-btn px-1.5 py-0.5 text-[10.5px]" onClick={() => setAdded(null)}>
            Dismiss
          </button>
        </div>
      )}

      <ul className="mt-2 space-y-0.5 border-t border-ink-800/70 pt-1.5">
        {BULLET_RULES.slice(0, 3).map((rule) => (
          <li key={rule} className="flex gap-1.5 text-[10px] leading-relaxed text-ink-600">
            <Sparkles className="mt-0.5 h-2.5 w-2.5 flex-none text-ink-700" />
            {rule}
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="flex h-4 w-4 flex-none items-center justify-center rounded-full bg-blue-600/25 text-[9.5px] font-semibold text-blue-200">
        {n}
      </span>
      <span className="text-[11px] font-medium text-ink-300">{children}</span>
    </div>
  )
}

/** A one-to-three-line box that grows with its value, including values set in code. */
function AutoTextarea({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (value: string) => void
  label: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      rows={2}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className="rf-input min-h-[32px] resize-none px-2 py-1 text-[11.5px] leading-relaxed"
    />
  )
}

function BuildOne({ family, onAdd }: { family: IdeaFamily; onAdd: (text: string) => void }) {
  const [verb, setVerb] = useState('Maintained')
  const [what, setWhat] = useState('')
  const [result, setResult] = useState<ResultKind>('cut')
  const [metric, setMetric] = useState('')
  const [amount, setAmount] = useState('')
  const [help, setHelp] = useState(false)

  const choice = RESULT_CHOICES.find((c) => c.kind === result) ?? RESULT_CHOICES[0]
  const preview = composeBullet({ verb, what, result, metric, amount })
  const hasNumber = preview ? /\d/.test(preview) : false
  const needsNumber = result !== 'none' && !(metric.trim() || amount.trim())

  return (
    <div className="space-y-2">
      <Step n={1}>What did you do?</Step>
      <div className="flex flex-wrap gap-1">
        {WIZARD_VERBS.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setVerb(v)}
            className={cx(
              'rounded-full border px-1.5 py-0.5 text-[10.5px] transition',
              verb === v
                ? 'border-blue-600/60 bg-blue-600/20 text-blue-100'
                : 'border-ink-800 text-ink-500 hover:border-ink-700 hover:text-ink-300',
            )}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[96px_1fr] gap-1.5">
        <input
          className="rf-input px-2 py-1 text-[11.5px]"
          value={verb}
          onChange={(e) => setVerb(e.target.value)}
          placeholder="Verb"
          aria-label="Action verb"
        />
        <input
          className="rf-input px-2 py-1 text-[11.5px]"
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          placeholder={`what you worked on, e.g. ${WIZARD_EXAMPLES[family]}`}
          aria-label="What you did"
        />
      </div>
      <p className="text-[10px] leading-relaxed text-ink-600">
        Write it naturally — “maintenance on lab PCs” becomes “Maintained lab PCs”.
      </p>

      <Step n={2}>What changed because of it?</Step>
      <div className="grid grid-cols-2 gap-1">
        {RESULT_CHOICES.map((c) => (
          <button
            key={c.kind}
            type="button"
            onClick={() => setResult(c.kind)}
            className={cx(
              'rounded-lg border px-1.5 py-1 text-left transition',
              result === c.kind
                ? 'border-blue-600/60 bg-blue-600/15'
                : 'border-ink-800 bg-ink-950/40 hover:border-ink-700',
            )}
          >
            <span className={cx('block text-[10.5px] font-medium', result === c.kind ? 'text-blue-100' : 'text-ink-300')}>
              {c.label}
            </span>
            <span className="block text-[9.5px] leading-tight text-ink-600">{c.example}</span>
          </button>
        ))}
      </div>
      <p className="text-[10px] leading-relaxed text-ink-600">
        Pick what actually happened. “No number yet” is allowed — the score will keep asking.
      </p>

      {result !== 'none' && (
        <>
          <Step n={3}>Add the number</Step>
          <div className={cx('grid gap-1.5', choice.metricLabel ? 'grid-cols-2' : 'grid-cols-1')}>
            {choice.metricLabel && (
              <label className="block">
                <span className="mb-0.5 block text-[9.5px] uppercase tracking-[0.06em] text-ink-600">
                  {choice.metricLabel}
                </span>
                <input
                  className="rf-input px-2 py-1 text-[11.5px]"
                  value={metric}
                  onChange={(e) => setMetric(e.target.value)}
                  placeholder={choice.metricPlaceholder}
                />
              </label>
            )}
            <label className="block">
              <span className="mb-0.5 block text-[9.5px] uppercase tracking-[0.06em] text-ink-600">
                {choice.amountLabel}
              </span>
              <input
                className="rf-input px-2 py-1 text-[11.5px]"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={choice.amountPlaceholder}
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => setHelp((v) => !v)}
            className="text-[10px] text-blue-300/70 underline-offset-2 hover:text-blue-200 hover:underline"
            aria-expanded={help}
          >
            {help ? 'Hide the list' : 'What counts as a number?'}
          </button>
          {help && (
            <ul className="space-y-0.5 rounded-lg border border-ink-800 bg-ink-950/60 px-2 py-1.5">
              {METRIC_KINDS.map((k) => (
                <li key={k.label} className="text-[10px] leading-relaxed text-ink-400">
                  <span className="text-ink-300">{k.label}</span>
                  <span className="text-ink-600"> — {k.example}</span>
                </li>
              ))}
              <li className="pt-0.5 text-[10px] text-ink-600">
                Small numbers count. “3 people”, “2 days”, “1 report a week” are all evidence.
              </li>
            </ul>
          )}
        </>
      )}

      <div className="rounded-lg border border-ink-800 bg-ink-950/60 px-2 py-1.5">
        <p className="mb-0.5 text-[9.5px] uppercase tracking-[0.08em] text-ink-600">Preview</p>
        <p className={cx('text-[11.5px] leading-relaxed', preview ? 'text-ink-200' : 'text-ink-600')}>
          {preview || 'Fill in step 1 and the sentence appears here.'}
        </p>
        {preview && (
          <div className="mt-1 flex flex-wrap gap-1">
            <span className="rounded-full border border-emerald-900/50 bg-emerald-950/30 px-1.5 py-0.5 text-[9.5px] text-emerald-300/90">
              Starts with a verb
            </span>
            {hasNumber ? (
              <span className="rounded-full border border-emerald-900/50 bg-emerald-950/30 px-1.5 py-0.5 text-[9.5px] text-emerald-300/90">
                Has a number
              </span>
            ) : (
              <span className="rounded-full border border-amber-900/50 bg-amber-950/25 px-1.5 py-0.5 text-[9.5px] text-amber-300/90">
                {needsNumber ? 'No number yet' : 'Add the number in step 3'}
              </span>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={!preview}
        onClick={() => onAdd(preview)}
        className="rf-btn rf-btn-primary w-full py-1 text-[11px] disabled:opacity-40"
      >
        <Wrench className="h-3 w-3" /> Add this bullet
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Rephrase({ onAdd, context }: { onAdd: (text: string) => void; context: BulletContext }) {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<RewriteResult | null>(null)
  const [drafts, setDrafts] = useState<string[]>([])
  const [numbers, setNumbers] = useState<string[]>([])

  const run = () => {
    const next = rewriteBullets(input)
    setResult(next)
    setDrafts(next.bullets.map((b) => b.text))
    setNumbers(next.bullets.map(() => ''))
  }

  const setNumber = (index: number, value: string) => {
    const bullet = result?.bullets[index]
    if (!bullet) return
    setNumbers((list) => list.map((n, i) => (i === index ? value : n)))
    setDrafts((list) => list.map((d, i) => (i === index ? insertMetric(bullet, value) : d)))
  }

  return (
    <div className="space-y-2">
      <textarea
        className="rf-input rf-textarea min-h-[62px] text-[11.5px]"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') run()
        }}
        placeholder={'e.g. "I do maintenance on lab PCs then move users from local accounts to Active Directory"'}
        aria-label="Describe the work in your own words"
      />
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={!input.trim()}
          onClick={run}
          className="rf-btn rf-btn-primary flex-1 py-1 text-[11px] disabled:opacity-40"
        >
          <Wand2 className="h-3 w-3" /> Make it ATS-ready
        </button>
        {input && (
          <button
            type="button"
            className="rf-btn px-2 py-1 text-[10.5px]"
            onClick={() => {
              setInput('')
              setResult(null)
              setDrafts([])
              setNumbers([])
            }}
          >
            Clear
          </button>
        )}
      </div>
      <p className="text-[10px] leading-relaxed text-ink-600">
        Verbs become past tense, “I” and “my” go, product names get their real casing, and one
        action becomes one bullet. Nothing is invented — check names and numbers before adding.
      </p>

      {result && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-[0.08em] text-ink-600">
              {result.bullets.length} bullet{result.bullets.length === 1 ? '' : 's'}
            </span>
            {result.bullets.length > 1 && (
              <button
                type="button"
                className="rf-btn ml-auto px-1.5 py-0.5 text-[10.5px]"
                onClick={() => drafts.forEach((d) => onAdd(d))}
              >
                <Plus className="h-3 w-3" /> Add all
              </button>
            )}
          </div>

          {result.bullets.map((bullet, i) => (
            <div key={i} className="rounded-lg border border-ink-800 bg-ink-950/60 px-2 py-1.5">
              <div className="flex items-start gap-1.5">
                <div className="min-w-0 flex-1">
                  <AutoTextarea
                    value={drafts[i] ?? bullet.text}
                    onChange={(next) =>
                      setDrafts((list) => list.map((d, idx) => (idx === i ? next : d)))
                    }
                    label={`Rewritten bullet ${i + 1}`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onAdd(drafts[i] ?? bullet.text)}
                  className="rf-btn rf-btn-primary mt-0.5 flex-none px-1.5 py-1 text-[10.5px]"
                  title="Add this bullet"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>

              <div className="mt-1 flex items-center gap-1.5">
                {!bullet.needsMetric ? (
                  <span className="rounded-full border border-emerald-900/50 bg-emerald-950/30 px-1.5 py-0.5 text-[9.5px] text-emerald-300/90">
                    Has a number
                  </span>
                ) : bullet.metricAt != null ? (
                  <>
                    <span className="text-[9.5px] leading-tight text-amber-300/80">
                      {bullet.metricHint.replace(/\s*e\.g\..*$/, '')}
                    </span>
                    <input
                      className="rf-input w-16 flex-none px-1 py-0.5 text-[10.5px]"
                      value={numbers[i] ?? ''}
                      onChange={(e) => setNumber(i, e.target.value)}
                      aria-label={`Number for bullet ${i + 1}`}
                      inputMode="numeric"
                    />
                  </>
                ) : (
                  <span className="text-[9.5px] leading-tight text-amber-300/80">
                    No number yet — {bullet.metricHint}
                  </span>
                )}
              </div>

              {bullet.changes.length > 0 && (
                <p className="mt-1 text-[9.5px] leading-relaxed text-ink-600">
                  changed:{' '}
                  {bullet.changes
                    .slice(0, 3)
                    .map((c) => `${c.from} → ${c.to}`)
                    .join(' · ')}
                  {bullet.changes.length > 3 ? ' · …' : ''}
                </p>
              )}
            </div>
          ))}

          {result.unparsed.length > 0 && (
            <div className="rounded-lg border border-amber-900/40 bg-amber-950/20 px-2 py-1.5">
              <p className="text-[10px] font-medium text-amber-200/90">Couldn't restructure this one</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-400">
                “{result.unparsed[0]}” — start with what you did: “I fixed…”, “I maintain…”, “I set up…”.
              </p>
            </div>
          )}

          {result.bullets.length === 0 && result.unparsed.length === 0 && (
            <p className="rounded-lg border border-ink-800 bg-ink-950/60 px-2 py-1.5 text-[10.5px] text-ink-400">
              Nothing to rewrite yet. Try one action per sentence.
            </p>
          )}
        </div>
      )}

      <AiRephrase input={input} context={context} onAdd={onAdd} />
      <AiSettings />
    </div>
  )
}

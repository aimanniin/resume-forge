import { useMemo, useState } from 'react'
import { Check, Lightbulb, Plus, RefreshCw, Sparkles, Wrench, X } from 'lucide-react'
import type { Entry } from '../../types'
import {
  BULLET_RULES, RESULT_LABEL, TAG_LABEL, VERBS, composeBullet, detectFamily, suggestIdeas,
  type IdeaTag, type ResultKind,
} from '../../lib/ideas'
import { rankedSkills } from '../../lib/write'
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

/**
 * "I have no idea what to put" — solved two ways: examples shaped for the role in
 * front of you, and a wizard that assembles one bullet from four short answers.
 */
export function BulletIdeas({
  sectionId,
  entry,
  onClose,
}: {
  sectionId: string
  entry: Entry
  onClose: () => void
}) {
  const resume = useStore((s) => s.active())
  const [tab, setTab] = useState<'ideas' | 'build'>('ideas')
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

      <p className="mb-2 text-[10.5px] leading-relaxed text-ink-500">
        {entry.title || entry.organization
          ? <>Examples for {FAMILY_LABEL[family] ?? 'this role'}. Anything in <span className="text-blue-300/90">[brackets]</span> is yours to replace — the score flags bullets with no number.</>
          : <>Add the job title first and the examples get sharper. Meanwhile, here is what a strong entry looks like.</>}
      </p>

      <div className="mb-2 flex gap-1">
        {(['ideas', 'build'] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cx(
              'rounded-md border px-2 py-1 text-[11px] transition',
              tab === id
                ? 'border-blue-600/60 bg-blue-600/20 text-blue-100'
                : 'border-ink-800 bg-ink-900/60 text-ink-400 hover:border-ink-700',
            )}
          >
            {id === 'ideas' ? 'Example bullets' : 'Build one'}
          </button>
        ))}
      </div>

      {tab === 'ideas' ? (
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
      ) : (
        <BuildOne onAdd={add} />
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

function BuildOne({ onAdd }: { onAdd: (text: string) => void }) {
  const [verb, setVerb] = useState<string>('Led')
  const [what, setWhat] = useState('')
  const [result, setResult] = useState<ResultKind>('cut')
  const [metric, setMetric] = useState('')
  const [amount, setAmount] = useState('')

  const preview = composeBullet({ verb, what, result, metric, amount })

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[92px_1fr] gap-1.5">
        <input
          className="rf-input px-2 py-1 text-[11.5px]"
          list="rf-verbs"
          value={verb}
          onChange={(e) => setVerb(e.target.value)}
          placeholder="Led"
          aria-label="Action verb"
        />
        <datalist id="rf-verbs">
          {VERBS.map((v) => <option key={v} value={v} />)}
        </datalist>
        <input
          className="rf-input px-2 py-1 text-[11.5px]"
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          placeholder="what you did, e.g. migration of the billing service"
          aria-label="What you did"
        />
      </div>

      <select
        className="rf-input px-2 py-1 text-[11.5px]"
        value={result}
        onChange={(e) => setResult(e.target.value as ResultKind)}
        aria-label="Result type"
      >
        {(Object.keys(RESULT_LABEL) as ResultKind[]).map((key) => (
          <option key={key} value={key}>{RESULT_LABEL[key]}</option>
        ))}
      </select>

      {result !== 'none' && (
        <div className="grid grid-cols-2 gap-1.5">
          <input
            className="rf-input px-2 py-1 text-[11.5px]"
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            placeholder={result === 'save' ? 'a week / a month' : result === 'reach' ? 'users / students' : 'invoice errors'}
            aria-label="What changed"
          />
          <input
            className="rf-input px-2 py-1 text-[11.5px]"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={result === 'raise' ? '95%' : result === 'cut' ? '40%' : '6 hours'}
            aria-label="By how much"
          />
        </div>
      )}

      <div className="rounded-lg border border-ink-800 bg-ink-950/60 px-2 py-1.5">
        <p className="mb-0.5 text-[9.5px] uppercase tracking-[0.08em] text-ink-600">Preview</p>
        <p className={cx('text-[11.5px] leading-relaxed', preview ? 'text-ink-200' : 'text-ink-600')}>
          {preview || 'Fill in what you did and a preview appears here.'}
        </p>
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

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, RefreshCw, Sparkles, Undo2, X } from 'lucide-react'
import { useStore } from '../../store/useStore'
import { auditSummary, rankedSkills, roleTitle, writeSummaries, type SummaryTone } from '../../lib/write'
import { cx } from '../../lib/utils'

const TONES: { id: SummaryTone; label: string; hint: string }[] = [
  { id: 'impact', label: 'Impact', hint: 'Leads with your strongest measured result' },
  { id: 'skills', label: 'Skills', hint: 'Leads with what you work with, then proof' },
  { id: 'concise', label: 'Short', hint: 'Two lines for tight, senior layouts' },
  { id: 'pivot', label: 'Pivot', hint: 'For a move into a different role' },
]

/**
 * Writes the summary from the resume's own skills, dates and bullets.
 * Nothing is invented: every number and employer comes from what the user typed.
 */
export function SummaryWriter({
  sectionId,
  onClose,
  onRestore,
  current,
}: {
  sectionId: string
  onClose: () => void
  onRestore: (text: string) => void
  current: string
}) {
  const resume = useStore((s) => s.active())
  const writeSummary = useStore((s) => s.writeSummary)

  const detected = useMemo(() => rankedSkills(resume, 10), [resume])
  const [tone, setTone] = useState<SummaryTone>('impact')
  const [role, setRole] = useState(roleTitle(resume))
  const [picked, setPicked] = useState<string[]>(detected.slice(0, 4))
  const [seed, setSeed] = useState(0)
  const [justUsed, setJustUsed] = useState<string | null>(null)
  const mounted = useRef(true)
  useEffect(() => () => {
    mounted.current = false
  }, [])

  // Three variations of the chosen style, so "Shuffle" always has something to show.
  const options = useMemo(() => {
    void tone
    void role
    void picked
    void seed
    const out = []
    for (let k = 0; k < 3; k++) {
      const list = writeSummaries(resume, { tone, role, skills: picked, seed: seed + k })
      if (list[0]) out.push({ ...list[0], id: `${list[0].id}-${k}` })
    }
    return out
  }, [resume, tone, role, picked, seed])

  const pivotNeedsTarget = !resume.target.role.trim()
  const previous = useRef(current)

  const use = (text: string) => {
    previous.current = current
    writeSummary(sectionId, text)
    setJustUsed(text)
  }

  return (
    <div className="rounded-xl border border-blue-900/40 bg-blue-950/10 p-2.5">
      <div className="mb-2 flex items-center gap-1.5">
        <Sparkles className="h-3.5 w-3.5 text-blue-400" />
        <span className="flex-1 text-[11.5px] font-semibold text-blue-200">Write my summary</span>
        <button type="button" className="rf-icon-btn" onClick={onClose} title="Close writer">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mb-2 flex flex-wrap gap-1">
        {TONES.map((item) => {
          const disabled = item.id === 'pivot' && pivotNeedsTarget
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              title={disabled ? 'Set a target role under Report → Job match first' : item.hint}
              onClick={() => setTone(item.id)}
              className={cx(
                'rounded-md border px-2 py-1 text-[11px] transition',
                tone === item.id
                  ? 'border-blue-600/60 bg-blue-600/20 text-blue-100'
                  : 'border-ink-800 bg-ink-900/60 text-ink-400 hover:border-ink-700',
                disabled && 'cursor-not-allowed opacity-40',
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <label className="mb-1 block text-[10.5px] uppercase tracking-[0.08em] text-ink-600">
        Title to open with
      </label>
      <input
        className="rf-input mb-2 text-[11.5px]"
        value={role}
        onChange={(e) => setRole(e.target.value)}
        placeholder="Senior Frontend Engineer"
      />

      {detected.length > 0 && (
        <>
          <label className="mb-1 block text-[10.5px] uppercase tracking-[0.08em] text-ink-600">
            Skills to feature
          </label>
          <div className="mb-2 flex flex-wrap gap-1">
            {detected.map((skill) => {
              const on = picked.includes(skill)
              return (
                <button
                  key={skill}
                  type="button"
                  onClick={() =>
                    setPicked((list) => (on ? list.filter((s) => s !== skill) : [...list, skill]))
                  }
                  className={cx(
                    'rounded-full border px-2 py-0.5 text-[10.5px] transition',
                    on
                      ? 'border-blue-700/60 bg-blue-600/15 text-blue-200'
                      : 'border-ink-800 text-ink-500 hover:border-ink-700 hover:text-ink-300',
                  )}
                >
                  {skill}
                </button>
              )
            })}
          </div>
        </>
      )}

      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[10.5px] uppercase tracking-[0.08em] text-ink-600">
          {options.length} option{options.length === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          className="rf-btn px-1.5 py-0.5 text-[10.5px]"
          onClick={() => setSeed((s) => s + 1)}
          title="Different skills and a different result from your bullets"
        >
          <RefreshCw className="h-3 w-3" /> Shuffle
        </button>
      </div>

      <div className="space-y-1.5">
        {options.length === 0 && (
          <p className="rounded-lg border border-ink-800 bg-ink-950/60 px-2.5 py-2 text-[11.5px] leading-relaxed text-ink-400">
            Nothing to summarise yet. Add a job title, a skill or a bullet — the writer composes
            only from what is already on the resume, so it will not invent experience.
          </p>
        )}
        {options.map((option) => {
          const flags = auditSummary(option.text)
          return (
            <div key={option.id} className="rounded-lg border border-ink-800 bg-ink-950/60 p-2">
              <div className="mb-1 flex items-center gap-1.5">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-ink-400">
                  {option.label}
                </span>
                <span className="text-[10px] tabular-nums text-ink-600">{option.chars} chars</span>
                {flags.map((flag) => (
                  <span key={flag} className="rounded bg-amber-950/50 px-1 text-[9.5px] text-amber-300/80">
                    {flag}
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => use(option.text)}
                  className="rf-btn rf-btn-primary ml-auto px-1.5 py-0.5 text-[10.5px]"
                >
                  <Check className="h-3 w-3" /> Use
                </button>
              </div>
              <p className="text-[11.5px] leading-relaxed text-ink-300">{option.text}</p>
              <p className="mt-1 text-[10px] text-ink-600">{option.notes.join(' · ')}</p>
            </div>
          )
        })}
      </div>

      {justUsed && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-emerald-900/40 bg-emerald-950/20 px-2 py-1.5">
          <Check className="h-3 w-3 flex-none text-emerald-400" />
          <span className="flex-1 text-[10.5px] text-emerald-200/80">Summary replaced.</span>
          <button
            type="button"
            className="rf-btn px-1.5 py-0.5 text-[10.5px]"
            onClick={() => {
              onRestore(previous.current)
              setJustUsed(null)
            }}
          >
            <Undo2 className="h-3 w-3" /> Undo
          </button>
        </div>
      )}
    </div>
  )
}

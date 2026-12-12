import { useMemo, useState } from 'react'
import { ArrowRight, Check, Cpu, RotateCcw, Sparkles, Wand2 } from 'lucide-react'
import type { AtsResult, Resume } from '../../types'
import { analyseResume } from '../../lib/ats'
import { AiError, aiAdvice, aiQuestion, aiRepair, type Advice, type RepairContext } from '../../lib/ai'
import { aiSettings, useAiStore } from '../../store/aiStore'
import { aiQueue, applyFixes, buildFixes, fixLabel, planLine, resumeBody, type Fix } from '../../lib/repair'
import { useStore } from '../../store/useStore'
import { cx } from '../../lib/utils'

/**
 * The repair tab. It answers two questions in order: what is costing points,
 * and what can be fixed without inventing anything. Wording repairs are
 * applied through the store one at a time and stay undoable; anything that
 * needs a fact only the user has is labelled as theirs to supply.
 */
export function Repair({ resume, result }: { resume: Resume; result: AtsResult }) {
  const patchBullet = useStore((s) => s.patchBullet)
  const patchProfile = useStore((s) => s.patchProfile)
  const writeSummary = useStore((s) => s.writeSummary)
  const addSkills = useStore((s) => s.addSkills)
  const ai = useAiStore()

  const [step, setStep] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [advice, setAdvice] = useState<Advice[]>([])
  const [metric, setMetric] = useState<{ fix: Fix; question: string; answer: string } | null>(null)
  const [done, setDone] = useState<Record<string, { label: string; revert: () => void }>>({})

  const plan = useMemo(() => buildFixes(resume, result), [resume, result])
  const projected = useMemo(
    () => analyseResume(applyFixes(resume, plan.filter((f) => f.auto))).score,
    [resume, plan],
  )
  const auto = plan.filter((f) => f.auto)
  const manual = plan.filter((f) => !f.auto)
  const busy = step !== ''

  const skillsSection = resume.sections.find((s) => s.kind === 'skills')
  const skillsEntry = skillsSection?.entries[0]

  const record = (key: string, label: string, revert: () => void) =>
    setDone((prev) => ({ ...prev, [key]: { label, revert } }))

  function applyText(fix: Fix, text: string) {
    if (!fix.target) return
    const was = fix.was ?? ''
    if (fix.kind === 'summary') {
      writeSummary(fix.target.sectionId, text)
      record(fix.key, 'summary', () => writeSummary(fix.target!.sectionId, was))
      return
    }
    patchBullet(fix.target.sectionId, fix.target.entryId, fix.target.index, text)
    record(fix.key, 'bullet', () =>
      patchBullet(fix.target!.sectionId, fix.target!.entryId, fix.target!.index, was),
    )
  }

  function applyOne(fix: Fix, text?: string) {
    if (done[fix.key]) return
    if (fix.kind === 'skills' && fix.terms?.length) {
      const terms = fix.terms
      addSkills(terms)
      record(fix.key, 'skills', () => {
        if (!skillsSection || !skillsEntry) return
        for (const term of terms) useStore.getState().removeTag(skillsSection.id, skillsEntry.id, term)
      })
      return
    }
    if (fix.kind === 'headline' && fix.headline) {
      const previous = resume.profile.headline
      patchProfile({ headline: fix.headline })
      record(fix.key, 'headline', () => patchProfile({ headline: previous }))
      return
    }
    const next = text ?? fix.text
    if (next) applyText(fix, next)
  }

  function fixWhatICan() {
    setError('')
    let count = 0
    for (const fix of auto) {
      if (done[fix.key]) continue
      applyOne(fix)
      count += 1
    }
    setNote(count ? `${count} fix${count === 1 ? '' : 'es'} applied. Undo is below the list.` : 'Nothing left that wording alone can fix.')
  }

  /** A line with no number: the model asks one question, the answer is the fact, then it rewrites. */
  async function askNumber(fix: Fix) {
    setError('')
    setStep('Thinking of the one question to ask…')
    try {
      const question = await aiQuestion(fix.was ?? fix.detail, { role: resume.target.role }, { settings: aiSettings() })
      setMetric({ fix, question, answer: '' })
    } catch (err) {
      setError(err instanceof AiError ? err.message : 'The model could not be reached.')
    } finally {
      setStep('')
    }
  }

  async function useNumber() {
    if (!metric?.answer.trim()) return
    const { fix, answer } = metric
    setError('')
    setStep('Writing the line with your figure…')
    try {
      const section = resume.sections.find((s) => s.id === fix.target?.sectionId)
      const entry = section?.entries.find((e) => e.id === fix.target?.entryId)
      const res = await aiRepair(
        fix.was ?? fix.detail,
        { ...repairContext(fix, resume, result, entry?.bullets), facts: answer.trim() },
        { settings: aiSettings(), kind: 'bullet' },
      )
      applyText(fix, res.text)
      setMetric(null)
      setNote('Written with the figure you gave. Undo is below the list.')
    } catch (err) {
      setError(err instanceof AiError ? err.message : 'The model could not be reached.')
    } finally {
      setStep('')
    }
  }

  /** One line, on demand: the model only sees this bullet and its siblings. */
  async function askOne(fix: Fix) {
    setError('')
    setStep('Rewriting one line…')
    try {
      const section = resume.sections.find((s) => s.id === fix.target?.sectionId)
      const entry = section?.entries.find((e) => e.id === fix.target?.entryId)
      const res = await aiRepair(fix.was ?? fix.detail, repairContext(fix, resume, result, entry?.bullets), {
        settings: aiSettings(),
        kind: fix.kind === 'summary' ? 'summary' : 'bullet',
      })
      applyText(fix, res.text)
      setNote('Rewrite applied. Undo it below if it does not sound like you.')
    } catch (err) {
      setError(err instanceof AiError ? err.message : 'The model could not be reached.')
    } finally {
      setStep('')
    }
  }

  async function rewriteWithModel() {
    setError('')
    const queue = aiQueue(plan).filter((f) => !done[f.key])
    if (!queue.length) {
      setNote('Nothing in the queue needs the model — the checks are asking for facts, not phrasing.')
      return
    }
    const settings = aiSettings()
    let applied = 0
    try {
      for (let i = 0; i < queue.length; i += 1) {
        const fix = queue[i]
        setStep(`Rewriting ${i + 1} of ${queue.length}…`)
        const section = resume.sections.find((s) => s.id === fix.target?.sectionId)
        const entry = section?.entries.find((e) => e.id === fix.target?.entryId)
        const res = await aiRepair(
          fix.was ?? fix.text ?? fix.detail,
          repairContext(fix, resume, result, entry?.bullets),
          { settings, kind: fix.kind === 'summary' ? 'summary' : 'bullet' },
        )
        applyText(fix, res.text)
        applied += 1
      }
      setNote(`The model rewrote ${applied} line${applied === 1 ? '' : 's'}. Check that each one still sounds like you.`)
    } catch (err) {
      setError(err instanceof AiError ? err.message : 'The model could not be reached.')
    } finally {
      setStep('')
    }
  }

  async function askAdvice() {
    setError('')
    setStep('Reading the resume…')
    try {
      const items = plan.slice(0, 3).map((f) => ({
        label: fixLabel(f),
        text: f.was ?? f.terms?.join(', ') ?? f.title,
        gain: f.gain,
      }))
      const list = await aiAdvice(
        {
          score: result.score,
          role: resume.target.role,
          plan: items.map((i) => `${i.label} (${i.gain > 0 ? '+' : ''}${i.gain}) — ${i.text}`),
          missing: result.keywords.missing.slice(0, 10).map((k) => k.term),
          matched: result.keywords.required.filter((k) => k.matched).slice(0, 10).map((k) => k.term),
          body: resumeBody(resume),
          items,
        },
        { settings: aiSettings() },
      )
      setAdvice(list)
    } catch (err) {
      setError(err instanceof AiError ? err.message : 'The model could not be reached.')
    } finally {
      setStep('')
    }
  }

  function undoOne(key: string) {
    done[key]?.revert()
    setDone((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function undoAll() {
    for (const key of Object.keys(done).reverse()) done[key].revert()
    setDone({})
    setNote('')
  }

  const remaining = plan.filter((f) => !done[f.key])
  const doneCount = Object.keys(done).length

  return (
    <div className="mt-4 space-y-3">
      <div className="rf-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[12px] uppercase tracking-[0.12em] text-ink-600">Score now</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[26px] font-semibold tabular-nums text-white">{result.score}</span>
              {projected > result.score && (
                <>
                  <ArrowRight className="h-4 w-4 text-ink-600" />
                  <span className="text-[20px] font-semibold tabular-nums text-emerald-300">{projected}</span>
                  <span className="text-[11px] text-ink-500">after the repairs below</span>
                </>
              )}
            </div>
            <p className="mt-1 text-[11.5px] text-ink-500">{planLine(plan, projected)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rf-btn rf-btn-primary px-3 py-1.5 text-[12px]"
              onClick={fixWhatICan}
              disabled={busy || !auto.some((f) => !done[f.key])}
              title="Apply every repair that needs no new facts"
            >
              <Wand2 className="h-3.5 w-3.5" /> Fix what I can
            </button>
            <button
              type="button"
              className="rf-btn px-3 py-1.5 text-[12px]"
              onClick={rewriteWithModel}
              disabled={busy || !ai.enabled}
              title={ai.enabled ? 'Rewrite the weakest lines with the local model' : 'Enable the local model first'}
            >
              <Cpu className="h-3.5 w-3.5" /> {ai.model}
            </button>
          </div>
        </div>
        {step && <p className="mt-2 text-[11.5px] text-sky-300">{step}</p>}
        {note && !step && <p className="mt-2 text-[11.5px] text-emerald-300">{note}</p>}
        {error && <p className="mt-2 text-[11.5px] text-rose-300">{error}</p>}
        {!ai.enabled && (
          <p className="mt-2 text-[11.5px] text-ink-500">
            The model is off. Everything on this tab except the rewrite button works without it.
          </p>
        )}
      </div>

      <div className="rf-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[12.5px] font-semibold text-white">What needs attention</h3>
            <p className="mt-0.5 text-[11.5px] text-ink-500">
              Ranked by what it costs. Points shown are measured by re-scoring, so they reflect this resume.
            </p>
          </div>
          <button
            type="button"
            className="rf-btn px-2 py-1 text-[10.5px]"
            onClick={askAdvice}
            disabled={busy || !ai.enabled}
            title="Ask the model which three things to fix first"
          >
            <Sparkles className="h-3 w-3" /> Read it for me
          </button>
        </div>

        {advice.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-l-2 border-sky-500/40 pl-3">
            {advice.map((item) => (
              <li key={`${item.area}-${item.quote ?? ''}`} className="text-[11.5px] leading-relaxed text-ink-300">
                <span className="font-semibold text-sky-300">{item.area}</span>
                <span className="text-ink-600"> · </span>
                {item.fix}
                {item.quote && (
                  <span className="mt-0.5 block truncate border-l border-ink-700 pl-2 text-[10.5px] italic text-ink-500">
                    “{item.quote}”
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}

        {metric && (
          <div className="mt-3 rounded-lg border border-sky-400/30 bg-sky-400/[0.06] p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11.5px] leading-relaxed text-ink-200">{metric.question}</p>
              <button
                type="button"
                className="rf-btn shrink-0 px-2 py-1 text-[10.5px]"
                onClick={() => setMetric(null)}
              >
                Close
              </button>
            </div>
            <p className="mt-1.5 truncate border-l border-sky-400/30 pl-2 text-[10.5px] italic text-ink-500">
              {metric.fix.was ?? metric.fix.detail}
            </p>
            <div className="mt-2 flex gap-1.5">
              <input
                className="rf-input min-w-0 flex-1 px-2 py-1 text-[11.5px]"
                placeholder="Your answer, e.g. 40 engineers across 6 teams"
                value={metric.answer}
                onChange={(e) => setMetric((m) => (m ? { ...m, answer: e.target.value } : m))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void useNumber()
                }}
              />
              <button
                type="button"
                className="rf-btn rf-btn-primary shrink-0 px-2 py-1 text-[10.5px]"
                onClick={() => void useNumber()}
                disabled={busy || !metric.answer.trim()}
              >
                Write it in
              </button>
            </div>
          </div>
        )}

        <ul className="mt-3 space-y-1.5">
          {remaining.map((fix) => (
            <FixRow
              key={fix.key}
              fix={fix}
              onApply={applyOne}
              onAsk={askOne}
              onNumber={ai.enabled ? askNumber : undefined}
              disabled={busy || !ai.enabled}
            />
          ))}
          {!remaining.length && (
            <li className="flex items-center gap-2 text-[11.5px] text-emerald-300">
              <Check className="h-3.5 w-3.5" /> Everything on the list is done.
            </li>
          )}
        </ul>

        {doneCount > 0 && (
          <div className="mt-3 border-t border-white/5 pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-ink-500">{doneCount} applied this session</span>
              <button type="button" className="rf-btn px-2 py-1 text-[10.5px]" onClick={undoAll}>
                <RotateCcw className="h-3 w-3" /> Undo all
              </button>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {Object.keys(done).map((key) => (
                <button
                  key={key}
                  type="button"
                  className="rf-btn px-1.5 py-0.5 text-[10px] text-ink-400"
                  onClick={() => undoOne(key)}
                  title="Put this line back"
                >
                  undo {done[key].label}
                </button>
              ))}
            </div>
          </div>
        )}

        {manual.length > 0 && (
          <p className="mt-3 text-[11px] leading-relaxed text-ink-600">
            {manual.length} item{manual.length === 1 ? '' : 's'} on this list need something only you can supply — a
            number, a tool, a real result. The app will not invent them, so they are left for you.
          </p>
        )}
      </div>
    </div>
  )
}

/** What the model is allowed to see for one line: the job, the siblings, the problem. */
function repairContext(fix: Fix, resume: Resume, result: AtsResult, siblings?: string[]): RepairContext {
  return {
    role: resume.target.role,
    level: resume.target.level,
    keywords: result.keywords.required.slice(0, 8).map((k) => k.term),
    siblings: (siblings ?? []).filter((b, idx) => idx !== fix.target?.index && b.trim()),
    problems: [fix.title, fix.action],
  }
}

/** Switches to the editor and unfolds the section/entry the fix points at. */
function openInEditor(fix: Fix) {
  const store = useStore.getState()
  const collapsed = { ...store.ui.collapsed }
  if (fix.target) {
    collapsed[fix.target.sectionId] = false
    collapsed[fix.target.entryId] = false
  }
  store.setUi({ panel: 'content', pane: 'preview', collapsed })
}

function FixRow({
  fix,
  onApply,
  onAsk,
  onNumber,
  disabled,
}: {
  fix: Fix
  onApply: (fix: Fix) => void
  onAsk: (fix: Fix) => void
  onNumber?: (fix: Fix) => void
  disabled: boolean
}) {
  const tone =
    fix.severity === 'critical' ? 'bg-rose-400' : fix.severity === 'warning' ? 'bg-amber-400' : 'bg-sky-400'
  return (
    <li className="group rounded-md border border-white/5 px-2.5 py-2 hover:border-white/10">
      <div className="flex items-start gap-2">
        <span className={cx('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', tone)} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[12px] font-medium text-ink-200">{fix.title}</span>
            {fix.gain > 0 && (
              <span className="rounded bg-white/5 px-1 py-0.5 text-[9.5px] tabular-nums text-emerald-300">
                ≈+{fix.gain}
              </span>
            )}
            <span className="text-[9.5px] uppercase tracking-[0.08em] text-ink-600">
              {fix.auto ? 'wording' : fix.needsModel ? 'model can try' : 'needs your fact'}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-ink-500" title={fix.detail}>
            {fix.detail}
          </p>
          {fix.auto && fix.was && fix.text && fix.was !== fix.text && (
            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-emerald-200/80">
              {fix.kind === 'skills' ? fix.action : fix.text}
            </p>
          )}
          {!fix.auto && <p className="mt-1 text-[11px] leading-relaxed text-ink-500">{fix.action}</p>}
          {fix.kind === 'skills' && fix.terms && (
            <p className="mt-1 text-[11px] text-ink-500">{fix.terms.join(' · ')}</p>
          )}
        </div>
        {fix.auto ? (
          <button
            type="button"
            className="rf-btn shrink-0 px-2 py-1 text-[10.5px]"
            onClick={() => onApply(fix)}
            disabled={disabled}
          >
            Apply
          </button>
        ) : fix.needsModel ? (
          <button
            type="button"
            className="rf-btn shrink-0 px-2 py-1 text-[10.5px]"
            onClick={() => onAsk(fix)}
            disabled={disabled}
            title="Ask the model to rewrite this line, then check it reads like you"
          >
            Ask
          </button>
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            {onNumber && fix.target && (fix.kind === 'bullet' || fix.kind === 'manual') && (
              <button
                type="button"
                className="rf-btn px-2 py-1 text-[10.5px]"
                onClick={() => onNumber(fix)}
                disabled={disabled}
                title="The model asks you one question, then rewrites the line with your figure"
              >
                Add a number
              </button>
            )}
            <button
              type="button"
              className="rf-btn px-2 py-1 text-[10.5px]"
              onClick={() => openInEditor(fix)}
              title="Open the editor at this item"
            >
              Open
            </button>
          </div>
        )}
      </div>
    </li>
  )
}

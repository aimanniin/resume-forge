import { Check, CircleDashed, MinusCircle, Plus } from 'lucide-react'
import type { Resume, SectionKind } from '../../types'
import { coreStatus, skeletonScore, STATE_LABEL } from '../../lib/structure'
import { useStore } from '../../store/useStore'
import { cx } from '../../lib/utils'

const TONE = {
  ready: { dot: 'border-emerald-800 bg-emerald-950/60 text-emerald-400', text: 'text-ink-300' },
  thin: { dot: 'border-amber-800/70 bg-amber-950/40 text-amber-400', text: 'text-amber-200/80' },
  empty: { dot: 'border-amber-800/70 bg-amber-950/40 text-amber-400', text: 'text-amber-200/80' },
  hidden: { dot: 'border-ink-700 bg-ink-900 text-ink-400', text: 'text-ink-400' },
  missing: { dot: 'border-rose-900 bg-rose-950/40 text-rose-400', text: 'text-rose-200/80' },
} as const

function scrollTo(sectionId: string) {
  const el = document.getElementById(`sec-${sectionId}`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/**
 * The ATS skeleton, always on screen. The four required sections are listed even
 * when they are missing, so deleting one never leaves you guessing what to add back.
 */
export function StructureCheck({ resume }: { resume: Resume }) {
  const restoreCore = useStore((s) => s.restoreCore)
  const patchSection = useStore((s) => s.patchSection)
  const status = coreStatus(resume)
  const ready = skeletonScore(resume)
  const missing = status.filter((s) => s.state === 'missing' || s.state === 'hidden')

  return (
    <div className="rf-card overflow-hidden">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-400">ATS skeleton</span>
        <span className={cx('text-[11px] tabular-nums', ready === 4 ? 'text-emerald-400' : 'text-ink-500')}>
          {ready}/4 ready
        </span>
        {missing.length > 0 && (
          <button
            type="button"
            onClick={() => restoreCore()}
            className="rf-btn ml-auto px-1.5 py-0.5 text-[10.5px]"
            title="Put back every missing required section"
          >
            <Plus className="h-3 w-3" /> Add {missing.length}
          </button>
        )}
      </div>

      <div className="divide-y divide-ink-800/60 border-t border-ink-800/60">
        {status.map((item) => {
          const tone = TONE[item.state]
          return (
            <div key={item.kind} className="group flex items-start gap-2 px-2.5 py-1.5">
              <span
                className={cx(
                  'mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full border',
                  tone.dot,
                )}
              >
                {item.state === 'ready' ? (
                  <Check className="h-2.5 w-2.5" />
                ) : item.state === 'missing' || item.state === 'hidden' ? (
                  <MinusCircle className="h-2.5 w-2.5" />
                ) : (
                  <CircleDashed className="h-2.5 w-2.5" />
                )}
              </span>

              <button
                type="button"
                onClick={() => (item.sectionId ? scrollTo(item.sectionId) : restoreCore(item.kind as SectionKind))}
                className="min-w-0 flex-1 text-left"
                title={item.role}
              >
                <span className={cx('block truncate text-[11.5px] leading-tight', tone.text)}>{item.title}</span>
                <span className="block truncate text-[10px] leading-tight text-ink-600">
                  {item.state === 'missing' || item.state === 'hidden'
                    ? item.note
                    : item.state === 'ready'
                      ? item.note
                      : `${STATE_LABEL[item.state]} · ${item.note}`}
                </span>
              </button>

              {item.state === 'missing' ? (
                <button
                  type="button"
                  onClick={() => restoreCore(item.kind as SectionKind)}
                  className="rf-btn flex-none px-1.5 py-0.5 text-[10px]"
                >
                  Add
                </button>
              ) : item.state === 'hidden' ? (
                <button
                  type="button"
                  onClick={() => item.sectionId && patchSection(item.sectionId, { visible: true })}
                  className="rf-btn flex-none px-1.5 py-0.5 text-[10px]"
                >
                  Show
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => item.sectionId && scrollTo(item.sectionId)}
                  className="flex-none text-[10px] text-ink-600 opacity-0 transition group-hover:opacity-100 hover:text-ink-300"
                >
                  Open
                </button>
              )}
            </div>
          )
        })}
      </div>

      {ready < 4 && (
        <p className="border-t border-ink-800/60 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-ink-600">
          These four sections are what ATS software files your resume by. Everything else is optional.
        </p>
      )}
    </div>
  )
}

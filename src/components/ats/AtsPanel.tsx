import { useMemo, useState } from 'react'
import {
  AlertTriangle, Check, ChevronRight, ClipboardCopy, Cpu, FileText, Info, Plus, ScanLine,
  Sparkles, Target, Wand2, X,
} from 'lucide-react'
import type { AtsIssue, Resume } from '../../types'
import { analyseResume } from '../../lib/ats'
import { AiError, aiJobAd, JOB_LEVELS } from '../../lib/ai'
import { useAiStore } from '../../store/aiStore'
import { useProbe } from '../editor/LocalAi'
import { simulateParse } from '../../lib/text'
import { SAMPLE_JD } from '../../lib/defaults'
import { detectedSkills, textMentions } from '../../lib/keywords'
import { resumePlainText } from '../../lib/text'
import { useStore } from '../../store/useStore'
import { coreStatus } from '../../lib/structure'
import { cx } from '../../lib/utils'
import { Badge, Segmented, TextArea, TextInput } from '../ui'
import { Repair } from './Repair'

type Tab = 'overview' | 'fix' | 'match' | 'parse'

export function AtsPanel() {
  const resume = useStore((s) => s.active())
  const setUi = useStore((s) => s.setUi)
  const setRegion = useStore((s) => s.setRegion)
  const result = useMemo(() => analyseResume(resume), [resume])
  const [tab, setTab] = useState<Tab>('overview')

  const openSection = (kind: string) => {
    const section = resume.sections.find((s) => s.kind === kind)
    setUi({ panel: 'content' })
    if (section) {
      requestAnimationFrame(() => {
        document.getElementById(`sec-${section.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-6 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-white">ATS check</h2>
            <p className="mt-0.5 text-[12px] text-ink-500">{result.summaryLine}</p>
          </div>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'overview', label: 'Overview' },
              { value: 'fix', label: 'Fix it' },
              { value: 'match', label: resume.target.jobDescription ? 'Job match' : 'Job match ·' },
              { value: 'parse', label: 'Parse view' },
            ]}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-[10.5px] uppercase tracking-[0.08em] text-ink-600">Scored against</span>
          <Segmented
            value={result.region}
            onChange={(v) => setRegion(v)}
            options={[
              { value: 'MY', label: 'Malaysia' },
              { value: 'GLOBAL', label: 'International' },
            ]}
          />
          <span className="text-[11.5px] leading-relaxed text-ink-500">
            {resume.region ? '' : 'Detected from your résumé — pick one to override. '}
            {result.measuredMax < 100
              ? `${100 - result.measuredMax} of the 100 points are keyword match — paste a job ad to measure them.`
              : 'All 100 points are in play.'}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[190px_1fr]">
          <ScoreCard score={result.score} grade={result.grade} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat label="Words" value={String(result.stats.words)} />
            <Stat label="Bullets" value={String(result.stats.bullets)} />
            <Stat
              label="With metrics"
              value={result.stats.bullets ? `${Math.round((result.stats.quantifiedBullets / result.stats.bullets) * 100)}%` : '0%'}
              tone={result.stats.bullets && result.stats.quantifiedBullets / result.stats.bullets >= 0.4 ? 'good' : 'warn'}
            />
            <Stat label="Action verbs" value={result.stats.bullets ? `${Math.round((result.stats.actionBullets / result.stats.bullets) * 100)}%` : '0%'} />
            <Stat label="Experience" value={result.stats.yearsExperience ? `${result.stats.yearsExperience} yrs` : '—'} />
            <Stat label="Length" value={`${result.stats.pages} pg`} tone={result.stats.pages > 2.2 ? 'warn' : 'good'} />
          </div>
        </div>

        {tab === 'overview' && (
          <Overview resume={resume} result={result} openSection={openSection} onOpenMatch={() => setTab('match')} />
        )}
        {tab === 'fix' && <Repair resume={resume} result={result} />}
        {tab === 'match' && <JobMatch resume={resume} result={result} />}
        {tab === 'parse' && <ParseView resume={resume} />}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function ScoreCard({ score, grade }: { score: number; grade: string }) {
  const colour = score >= 85 ? '#34d399' : score >= 70 ? '#fbbf24' : '#fb7185'
  const r = 52
  const c = 2 * Math.PI * r
  return (
    <div className="rf-card flex flex-col items-center justify-center p-4">
      <div className="relative h-[132px] w-[132px]">
        <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
          <circle cx="66" cy="66" r={r} fill="none" stroke="#262c36" strokeWidth="9" />
          <circle
            cx="66" cy="66" r={r} fill="none" stroke={colour} strokeWidth="9" strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c - (c * score) / 100}
            style={{ transition: 'stroke-dashoffset .5s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[30px] font-semibold leading-none tabular-nums text-white">{score}</span>
          <span className="mt-1 text-[10px] uppercase tracking-[0.14em] text-ink-500">/ 100</span>
        </div>
      </div>
      <div className="mt-2 text-[12.5px] font-semibold" style={{ color: colour }}>{grade}</div>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'warn' }) {
  return (
    <div className="rf-card px-3 py-2">
      <div className={cx('text-[15px] font-semibold tabular-nums', tone === 'good' ? 'text-emerald-300' : tone === 'warn' ? 'text-amber-300' : 'text-ink-300')}>
        {value}
      </div>
      <div className="text-[10.5px] uppercase tracking-[0.08em] text-ink-600">{label}</div>
    </div>
  )
}

function Overview({
  resume, result, openSection, onOpenMatch,
}: {
  resume: Resume
  result: ReturnType<typeof analyseResume>
  openSection: (kind: string) => void
  onOpenMatch: () => void
}) {
  return (
    <div className="mt-4 space-y-4">
      <RequiredSections resume={resume} openSection={openSection} />

      <div className="rf-card p-4">
        <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">Score breakdown</h3>
        <div className="space-y-2.5">
          {result.categories.map((cat) => {
            const pct = cat.max ? (cat.score / cat.max) * 100 : 0
            const colour = cat.max === 0 ? '#3a4250' : pct >= 85 ? '#34d399' : pct >= 60 ? '#fbbf24' : '#fb7185'
            return (
              <div key={cat.id}>
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <span className="text-[12px] text-ink-300">{cat.label}</span>
                  <span className="flex-none text-[11px] tabular-nums text-ink-500">
                    {cat.max === 0 ? 'not measured' : `${cat.score}/${cat.max}`}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-ink-800">
                  <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: colour }} />
                </div>
                <p className="mt-0.5 text-[10.5px] text-ink-600">{cat.note}</p>
              </div>
            )
          })}
        </div>
        {!result.keywords.available && (
          <button
            type="button"
            onClick={onOpenMatch}
            className="mt-3 flex w-full items-center gap-2 rounded-lg border border-blue-900/50 bg-blue-950/30 px-3 py-2 text-left text-[11.5px] text-blue-300 transition hover:bg-blue-950/50"
          >
            <Target className="h-3.5 w-3.5 flex-none" />
            <span>Paste a job description to unlock keyword tailoring — it is 26 of the 100 points.</span>
          </button>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">
            Issues ({result.issues.length})
          </h3>
          <div className="flex gap-1.5">
            <Badge tone="bad">{result.issues.filter((i) => i.severity === 'critical').length} blocking</Badge>
            <Badge tone="warn">{result.issues.filter((i) => i.severity === 'warning').length} warning</Badge>
            <Badge>{result.issues.filter((i) => i.severity === 'tip').length} tip</Badge>
          </div>
        </div>

        {result.issues.length === 0 ? (
          <div className="rf-card flex items-center gap-3 p-4 text-[12.5px] text-emerald-300">
            <Check className="h-4 w-4" /> No issues found. Run it against a specific job description to go further.
          </div>
        ) : (
          <div className="space-y-1.5">
            {result.issues.map((issue) => (
              <IssueRow key={issue.id} issue={issue} onJump={openSection} />
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
        <div className="flex items-center gap-2 text-[11.5px] font-medium text-ink-400">
          <Info className="h-3.5 w-3.5" /> How this is scored
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
          The score weights six things ATS and recruiters actually test: section structure (18), achievement quality
          (30), keyword match against the job ad (26), contact parseability (10), formatting safety (8) and polish (8).
          Everything is computed from the resume text itself, using the same plain-text export an ATS would receive —
          no black box. Scoring against Malaysia adds the checks local recruiters actually apply — +60 or 0X phone
          format, a recognised state, Bahasa Malaysia alongside English, a CGPA for fresh graduates, and a warning
          where PDPA 2010 says to leave IC numbers and personal details off — but it changes what counts, not the
          total: the score is out of 100 either way.
        </p>
      </div>
    </div>
  )
}

const REQUIRED_TONE = {
  ready: 'text-emerald-400',
  thin: 'text-amber-400',
  empty: 'text-amber-400',
  hidden: 'text-ink-500',
  missing: 'text-rose-400',
} as const

/**
 * The four sections ATS files a resume by, always listed — including the ones that
 * are missing, with a one-click way to put them back.
 */
function RequiredSections({ resume, openSection }: { resume: Resume; openSection: (kind: string) => void }) {
  const status = coreStatus(resume)
  const restoreCore = useStore((s) => s.restoreCore)
  const patchSection = useStore((s) => s.patchSection)
  const ready = status.filter((s) => s.state === 'ready').length

  return (
    <div className="rf-card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">Required sections</h3>
        <span className={cx('text-[11px] tabular-nums', ready === 4 ? 'text-emerald-400' : 'text-ink-500')}>
          {ready} of 4 ready
        </span>
      </div>
      <div className="space-y-1">
        {status.map((item) => (
          <div key={item.kind} className="flex items-center gap-2">
            <span className={cx('w-3 flex-none text-center text-[11px]', REQUIRED_TONE[item.state])}>
              {item.state === 'ready' ? '✓' : item.state === 'missing' ? '✕' : item.state === 'hidden' ? '–' : '!'}
            </span>
            <span className="w-[132px] flex-none truncate text-[11.5px] text-ink-300">{item.title}</span>
            <span className="min-w-0 flex-1 truncate text-[10.5px] text-ink-600">{item.note}</span>
            {item.state === 'missing' ? (
              <button
                type="button"
                onClick={() => restoreCore(item.kind)}
                className="rf-btn flex-none px-1.5 py-0.5 text-[10px]"
              >
                <Plus className="h-3 w-3" /> Add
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
                onClick={() => openSection(item.kind)}
                className="flex-none text-[10px] text-ink-600 transition hover:text-ink-300"
              >
                Open
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-ink-600">
        These four headings are how ATS software files your content. Everything else is optional.
      </p>
    </div>
  )
}

const SEVERITY_ICON = {
  critical: <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />,
  warning: <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />,
  tip: <Sparkles className="h-3.5 w-3.5 text-blue-400" />,
}

function IssueRow({ issue, onJump }: { issue: AtsIssue; onJump: (kind: string) => void }) {
  const [open, setOpen] = useState(false)
  const kind = /experience|education|skill/i.exec(issue.title)?.[0]?.toLowerCase()

  return (
    <div className={cx('rf-card overflow-hidden', open && 'bg-ink-900/80')}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left">
        <span className="mt-0.5 flex-none">{SEVERITY_ICON[issue.severity]}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-medium text-ink-300">{issue.title}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-ink-600">
            <span className="uppercase tracking-[0.06em]">{issue.category}</span>
            <span>·</span>
            <span>impact {issue.weight.toFixed(1)} pts</span>
          </span>
        </span>
        <ChevronRight className={cx('mt-0.5 h-3.5 w-3.5 flex-none text-ink-600 transition-transform', open && 'rotate-90')} />
      </button>
      {open && (
        <div className="border-t border-ink-800/70 px-3 py-2.5 pl-9">
          <p className="text-[11.5px] leading-relaxed text-ink-400">{issue.detail}</p>
          {kind && (
            <button type="button" onClick={() => onJump(kind)} className="mt-2 rf-btn px-2 py-1 text-[11px]">
              <Wand2 className="h-3 w-3" /> Go to {kind} section
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function JobMatch({ resume, result }: { resume: Resume; result: ReturnType<typeof analyseResume> }) {
  const patchTarget = useStore((s) => s.patchTarget)
  const addSkills = useStore((s) => s.addSkills)
  const coverage = Math.round(result.keywords.coverage * 100)
  const detected = useMemo(
    () => detectedSkills(result.keywords.available ? resume.target.jobDescription : ''),
    [resume.target.jobDescription, result.keywords.available],
  )
  // Compare against the whole resume body — a skill listed as "React 18" is
  // already covered, and showing it as missing would be noise.
  const resumeText = useMemo(() => resumePlainText(resume), [resume])
  const suggestions = useMemo(() => {
    const seen = new Set<string>()
    return detected
      .filter((d) => d.length > 2 && !textMentions(resumeText, d))
      .filter((d) => {
        const key = d.replace(/s$/, '')
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .slice(0, 12)
  }, [detected, resumeText])
  const missing = result.keywords.missing

  // The ad is written for the title and level the user picks, using their own
  // skills only as a hint of what this team would plausibly ask for.
  const enabled = useAiStore((s) => s.enabled)
  const { status } = useProbe()
  const [busy, setBusy] = useState(false)
  const [adError, setAdError] = useState<string | null>(null)
  const ownSkills = useMemo(() => {
    const tags = resume.sections.filter((s) => s.kind === 'skills').flatMap((s) => s.entries.flatMap((e) => e.tags))
    return tags.filter(Boolean).slice(0, 10)
  }, [resume.sections])
  const level = resume.target.level ?? ''
  const ready = !status || status.state === 'ready'

  const draftAd = async () => {
    if (!resume.target.role.trim() || busy) return
    setBusy(true)
    setAdError(null)
    try {
      const state = useAiStore.getState()
      const ad = await aiJobAd(
        { role: resume.target.role, level, company: resume.target.company, skills: ownSkills },
        { settings: { enabled: state.enabled, baseUrl: state.baseUrl, model: state.model, apiKey: state.apiKey } },
      )
      patchTarget({ jobDescription: ad })
    } catch (err) {
      setAdError(err instanceof Error ? err.message : 'The local model failed.')
      const kind = err instanceof AiError ? err.kind : 'error'
      if (kind === 'offline' || kind === 'no-model' || kind === 'unauthorised') useAiStore.getState().setStatus(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="rf-card p-4">
        <div className="grid gap-2.5 sm:grid-cols-[1fr_150px]">
          <label className="block">
            <span className="rf-label">Target job title</span>
            <TextInput value={resume.target.role} onChange={(v) => patchTarget({ role: v })} placeholder="Senior Frontend Engineer" />
          </label>
          <label className="block">
            <span className="rf-label">Level</span>
            <select
              className="rf-input"
              value={level}
              onChange={(e) => patchTarget({ level: e.target.value })}
              title="The seniority the ad should be written for"
            >
              <option value="">Not set</option>
              {JOB_LEVELS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-2.5">
          <label className="block">
            <span className="rf-label">Company</span>
            <TextInput value={resume.target.company} onChange={(v) => patchTarget({ company: v })} placeholder="Grab" />
          </label>
        </div>
        <div className="mt-2.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="rf-label mb-0">Job description</span>
            <div className="flex items-center gap-2">
              {enabled && (
                <button
                  type="button"
                  disabled={!resume.target.role.trim() || busy}
                  onClick={() => void draftAd()}
                  className="rf-btn rf-btn-primary px-2 py-1 text-[10.5px] disabled:opacity-40"
                  title={
                    !resume.target.role.trim()
                      ? 'Type the target job title above first — the ad is written for it'
                      : ready
                        ? 'Write this ad on this machine, for the title and level above'
                        : 'No model answering — open the AI button in the toolbar'
                  }
                >
                  {busy ? <Cpu className="h-3 w-3 animate-pulse" /> : <Sparkles className="h-3 w-3" />}
                  {busy ? 'Writing the ad…' : 'Write the ad for me'}
                </button>
              )}
              <button type="button" className="text-[10.5px] text-ink-500 underline-offset-2 hover:text-ink-300 hover:underline" onClick={() => patchTarget({ jobDescription: SAMPLE_JD })}>
                load sample
              </button>
              {resume.target.jobDescription && (
                <button type="button" className="text-[10.5px] text-ink-500 hover:text-rose-300" onClick={() => patchTarget({ jobDescription: '' })}>
                  clear
                </button>
              )}
            </div>
          </div>
          <TextArea
            value={resume.target.jobDescription}
            minHeight={130}
            onChange={(v) => patchTarget({ jobDescription: v })}
            placeholder="Paste the full job ad — or type the title and level above and let the model write one. Responsibilities, requirements, nice-to-haves, all of it. Matching uses real term frequency, not a word list."
          />
          {adError && (
            <div className="mt-1.5 flex gap-1.5 rounded-lg border border-red-900/50 bg-red-950/25 px-2 py-1.5">
              <AlertTriangle className="mt-0.5 h-3 w-3 flex-none text-red-400" />
              <span className="min-w-0 flex-1 text-[10px] leading-relaxed text-red-200/90">{adError}</span>
            </div>
          )}
          <p className="mt-1 text-[10.5px] text-ink-600">
            {resume.target.jobDescription.length} characters
            {enabled && (
              <span className="text-ink-700">
                {' · '}an ad written here is a target, not your history — check the terms before you chase every one
              </span>
            )}
          </p>
        </div>
      </div>

      {!resume.target.jobDescription.trim() ? (
        <div className="rf-card flex flex-col items-center gap-2 p-8 text-center">
          <Target className="h-6 w-6 text-ink-600" />
          <p className="text-[12.5px] font-medium text-ink-400">No job description yet</p>
          <p className="max-w-sm text-[11.5px] leading-relaxed text-ink-500">
            Tailoring is the single biggest lever on ATS pass rates. Paste the ad and every missing term becomes a
            one-click addition.
          </p>
          <button type="button" className="rf-btn rf-btn-primary mt-1 px-3 py-1.5 text-[11.5px]" onClick={() => patchTarget({ jobDescription: SAMPLE_JD })}>
            <Sparkles className="h-3.5 w-3.5" /> Try it with a sample job ad
          </button>
        </div>
      ) : (
        <>
          <div className="rf-card p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">Keyword coverage</h3>
                <p className="mt-0.5 text-[11.5px] text-ink-500">
                  {result.keywords.required.filter((k) => k.matched).length} of {result.keywords.required.length} key
                  terms found · weighted by how often the ad repeats them
                </p>
              </div>
              <div
                className={cx(
                  'flex h-12 w-12 flex-none items-center justify-center rounded-full border-2 text-[13px] font-semibold tabular-nums',
                  coverage >= 70
                    ? 'border-emerald-700/60 text-emerald-300'
                    : coverage >= 45
                      ? 'border-amber-700/60 text-amber-300'
                      : 'border-rose-800/60 text-rose-300',
                )}
              >
                {coverage}%
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-800">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${coverage}%`,
                  background: coverage >= 70 ? '#34d399' : coverage >= 45 ? '#fbbf24' : '#fb7185',
                }}
              />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
              {coverage >= 75
                ? 'Strong match. Only add terms you can defend in an interview.'
                : 'Aim for 70%+ on the terms you genuinely own — stuffing terms you cannot evidence is the fastest way to fail a screening call.'}
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rf-card p-4">
              <h3 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-emerald-400/80">
                <Check className="h-3.5 w-3.5" /> Matched terms
              </h3>
              <div className="flex flex-wrap gap-1">
                {result.keywords.required.filter((k) => k.matched).map((k) => (
                  <span key={k.term} className="rounded-md border border-emerald-900/50 bg-emerald-950/30 px-1.5 py-0.5 text-[11px] text-emerald-300">
                    {k.term}
                    {k.partial && <span className="ml-1 text-[9.5px] opacity-60">~</span>}
                  </span>
                ))}
                {result.keywords.required.filter((k) => k.matched).length === 0 && (
                  <p className="text-[11.5px] text-ink-500">Nothing matched yet.</p>
                )}
              </div>
            </div>

            <div className="rf-card p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-amber-400/80">
                  <X className="h-3.5 w-3.5" /> Missing terms
                </h3>
                {missing.length > 0 && (
                  <button
                    type="button"
                    className="rf-btn px-1.5 py-0.5 text-[10.5px]"
                    onClick={() => addSkills(missing.slice(0, 6).map((m) => m.term))}
                  >
                    <Plus className="h-2.5 w-2.5" /> Add top 6
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {missing.map((k) => (
                  <button
                    key={k.term}
                    type="button"
                    onClick={() => addSkills([k.term])}
                    title={`Add "${k.term}" to your skills`}
                    className="group inline-flex items-center gap-1 rounded-md border border-amber-900/50 bg-amber-950/25 px-1.5 py-0.5 text-[11px] text-amber-200/90 transition hover:border-amber-700/70 hover:bg-amber-950/50"
                  >
                    {k.term}
                    <Plus className="h-2.5 w-2.5 opacity-40 transition group-hover:opacity-100" />
                  </button>
                ))}
                {missing.length === 0 && (
                  <p className="text-[11.5px] text-ink-400">Every extracted term appears in your resume.</p>
                )}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-ink-600">
                Adding a term only helps if it appears in a bullet too — ATS ranking usually checks the body, not just
                the skills line.
              </p>
            </div>
          </div>

          {suggestions.length > 0 && (
            <div className="rf-card p-4">
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">
                Hard skills in the ad you don&apos;t list
              </h3>
              <div className="flex flex-wrap gap-1">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => addSkills([s])}
                    className="inline-flex items-center gap-1 rounded-md border border-ink-700 bg-ink-850 px-1.5 py-0.5 text-[11px] text-ink-300 transition hover:border-blue-700/60 hover:text-white"
                  >
                    + {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rf-card p-4">
            <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">
              All extracted keyword weights
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {result.keywords.required.slice(0, 28).map((k) => (
                <span
                  key={k.term}
                  className={cx(
                    'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px]',
                    k.matched
                      ? 'border-ink-700 bg-ink-850 text-ink-400'
                      : 'border-ink-800 bg-ink-900 text-ink-500',
                  )}
                >
                  {k.term}
                  <span className="tabular-nums text-[9.5px] opacity-50">×{k.count}</span>
                </span>
              ))}
            </div>
          </div>
        </>
      )}

    </div>
  )
}

/* ------------------------------------------------------------------ */

function ParseView({ resume }: { resume: Resume }) {
  const parsed = useMemo(() => simulateParse(resume), [resume])
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(parsed.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="rf-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">
              <ScanLine className="h-3.5 w-3.5" /> What a parser extracts
            </h3>
            <p className="mt-0.5 text-[11px] text-ink-500">
              Plain text is the lowest common denominator. If it reads correctly here, it reads correctly in most ATS.
            </p>
          </div>
          <button type="button" className="rf-btn px-2 py-1 text-[11px]" onClick={copy}>
            {copied ? <Check className="h-3 w-3" /> : <ClipboardCopy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy text'}
          </button>
        </div>
        <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-ink-800 bg-ink-950 p-3 font-mono text-[10.5px] leading-relaxed text-ink-400">
{parsed.text}
        </pre>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rf-card p-4">
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">Detected fields</h3>
          <div className="space-y-1.5">
            {parsed.fields.map((f) => (
              <div key={f.label} className="flex items-start gap-2 text-[11.5px]">
                <span className={cx('mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full border', f.ok ? 'border-emerald-800 bg-emerald-950/50 text-emerald-400' : 'border-rose-800 bg-rose-950/40 text-rose-400')}>
                  {f.ok ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
                </span>
                <span className="w-24 flex-none text-ink-500">{f.label}</span>
                <span className="min-w-0 truncate text-ink-300">{f.value || '—'}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rf-card p-4">
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">Section detection</h3>
          <div className="space-y-1">
            {parsed.headings.map((h) => (
              <div key={h.title} className="flex items-center gap-2 text-[11.5px]">
                <span className={cx('h-1.5 w-1.5 flex-none rounded-full', h.recognized ? 'bg-emerald-400' : 'bg-amber-400')} />
                <span className="truncate text-ink-300">{h.title}</span>
                <span className={cx('ml-auto flex-none text-[10px]', h.recognized ? 'text-emerald-400/80' : 'text-amber-400/80')}>
                  {h.recognized ? 'recognised' : 'custom block'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rf-card p-4">
        <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500">
          Roles read from the experience section
        </h3>
        {parsed.roles.length === 0 ? (
          <p className="text-[11.5px] text-ink-500">No roles detected — add an Experience section.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-ink-800">
            <table className="w-full text-left text-[11.5px]">
              <thead className="bg-ink-950 text-[10px] uppercase tracking-[0.06em] text-ink-600">
                <tr>
                  <th className="px-2.5 py-1.5 font-medium">Title</th>
                  <th className="px-2.5 py-1.5 font-medium">Company</th>
                  <th className="px-2.5 py-1.5 font-medium">Dates</th>
                </tr>
              </thead>
              <tbody>
                {parsed.roles.map((r, i) => (
                  <tr key={i} className="border-t border-ink-800/70">
                    <td className="px-2.5 py-1.5 text-ink-300">{r.title || '—'}</td>
                    <td className="px-2.5 py-1.5 text-ink-400">{r.company || '—'}</td>
                    <td className="px-2.5 py-1.5 tabular-nums text-ink-500">{r.dates || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-ink-600">
          <FileText className="h-3 w-3" /> {parsed.bulletCount} bullets · {parsed.charCount} characters
        </p>
      </div>
    </div>
  )
}

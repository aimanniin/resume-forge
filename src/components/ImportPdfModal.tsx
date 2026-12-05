import { useCallback, useRef, useState } from 'react'
import {
  AlertTriangle, Check, FileText, Loader2, ScanLine, Upload, X,
} from 'lucide-react'
import type { ImportReport } from '../lib/pdfImport'
import { parseResumeFromText } from '../lib/pdfImport'
import { extractPdfLines } from '../lib/pdfText'
import { useStore } from '../store/useStore'
import type { Resume } from '../types'
import { cx } from '../lib/utils'
import { Modal } from './ui'

/**
 * pdf.js is ~1 MB, so it is only fetched when someone actually imports a PDF.
 * Keeping it out of the main bundle keeps the builder fast to load.
 */
let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist')
      const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
      return pdfjs
    })()
  }
  return pdfjsPromise
}

type Phase =
  | { step: 'idle' }
  | { step: 'reading'; fileName: string }
  | { step: 'review'; fileName: string; resume: Resume; report: ImportReport }
  | { step: 'error'; fileName?: string; message: string }

const MAX_BYTES = 15 * 1024 * 1024

export function ImportPdfModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>({ step: 'idle' })
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const importResume = useStore((s) => s.importResume)

  const reset = useCallback(() => {
    setPhase({ step: 'idle' })
    setDragging(false)
  }, [])

  const close = useCallback(() => {
    reset()
    onClose()
  }, [onClose, reset])

  const handleFile = useCallback(async (file: File) => {
    if (!/pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setPhase({ step: 'error', fileName: file.name, message: 'That is not a PDF. Export the document as PDF (not DOCX or an image) and try again.' })
      return
    }
    if (file.size > MAX_BYTES) {
      setPhase({ step: 'error', fileName: file.name, message: 'This file is larger than 15 MB. Resumes are usually under 1 MB — check you picked the right file.' })
      return
    }
    setPhase({ step: 'reading', fileName: file.name })
    try {
      const buffer = await file.arrayBuffer()
      const pdfjs = await loadPdfJs()
      const text = await extractPdfLines(buffer, pdfjs as never)
      const parsed = parseResumeFromText(text, { fileName: file.name })
      setPhase({ step: 'review', fileName: file.name, resume: parsed.resume, report: parsed.report })
    } catch (error) {
      const name = (error as { name?: string })?.name ?? ''
      const message =
        name === 'PasswordException'
          ? 'This PDF is password protected. Remove the password (open it, then print/export as a new PDF) and import again.'
          : `Could not read this PDF: ${(error as Error)?.message ?? 'unknown error'}`
      setPhase({ step: 'error', fileName: file.name, message })
    }
  }, [])

  const confirm = () => {
    if (phase.step !== 'review') return
    importResume(phase.resume)
    close()
  }

  return (
    <Modal open={open} onClose={close} title="Import a CV or resume from PDF" wide>
      {phase.step === 'idle' && (
        <div>
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              const file = e.dataTransfer.files?.[0]
              if (file) void handleFile(file)
            }}
            onClick={() => inputRef.current?.click()}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition',
              dragging
                ? 'border-blue-500/70 bg-blue-950/20'
                : 'border-ink-700 bg-ink-950/40 hover:border-ink-600 hover:bg-ink-900/40',
            )}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-ink-700 bg-ink-850">
              <Upload className="h-4 w-4 text-ink-400" />
            </div>
            <p className="text-[13px] font-medium text-ink-300">Drop your PDF here, or click to choose a file</p>
            <p className="max-w-sm text-[11.5px] leading-relaxed text-ink-500">
              The text is read in your browser and turned into editable sections. Nothing is uploaded —
              there is no server to upload to.
            </p>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleFile(file)
              e.target.value = ''
            }}
          />
          <div className="mt-3 space-y-1.5 rounded-lg border border-ink-800 bg-ink-900/40 px-3 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-500">What to expect</p>
            <ul className="space-y-1 text-[11.5px] leading-relaxed text-ink-400">
              <li>· Single-column PDFs import almost perfectly; two-column layouts are merged into one column.</li>
              <li>· Scanned or image-only PDFs have no text layer and cannot be read without OCR.</li>
              <li>· You review everything before it is added — nothing is overwritten.</li>
            </ul>
          </div>
        </div>
      )}

      {phase.step === 'reading' && (
        <div className="flex flex-col items-center gap-3 py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
          <p className="text-[12.5px] text-ink-300">Reading {phase.fileName}…</p>
          <p className="text-[11px] text-ink-500">Parsing text layer and detecting sections</p>
        </div>
      )}

      {phase.step === 'error' && (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-900/50 bg-rose-950/30 px-3 py-2.5">
            <X className="mt-0.5 h-4 w-4 flex-none text-rose-400" />
            <div>
              <p className="text-[12.5px] font-medium text-rose-200">Import failed</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-rose-200/70">{phase.message}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="rf-btn" onClick={close}>Close</button>
            <button type="button" className="rf-btn rf-btn-primary" onClick={reset}>Try another file</button>
          </div>
        </div>
      )}

      {phase.step === 'review' && (
        <ReviewStep
          fileName={phase.fileName}
          resume={phase.resume}
          report={phase.report}
          onCancel={close}
          onConfirm={confirm}
          onRetry={reset}
        />
      )}
    </Modal>
  )
}

function ReviewStep({
  fileName, resume, report, onCancel, onConfirm, onRetry,
}: {
  fileName: string
  resume: Resume
  report: ImportReport
  onCancel: () => void
  onConfirm: () => void
  onRetry: () => void
}) {
  const empty = report.sections.length === 0
  const confidencePct = Math.round(report.confidence * 100)
  const confidenceColour = report.confidence >= 0.7 ? 'text-emerald-300' : report.confidence >= 0.4 ? 'text-amber-300' : 'text-rose-300'
  const totalEntries = report.sections.reduce((n, s) => n + s.entries, 0)
  const totalBullets = report.sections.reduce((n, s) => n + s.bullets, 0)

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-ink-800 bg-ink-950/50 px-3 py-2">
        <FileText className="h-4 w-4 flex-none text-ink-500" />
        <span className="min-w-0 flex-1 truncate text-[12px] text-ink-300">{fileName}</span>
        <span className="flex-none text-[11px] text-ink-500">
          {report.pages} page{report.pages > 1 ? 's' : ''} · {report.chars.toLocaleString()} chars
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Metric label="Sections" value={String(report.sections.length)} />
        <Metric label="Entries" value={String(totalEntries)} />
        <Metric label="Bullets" value={String(totalBullets)} />
        <div className="rf-card px-3 py-2">
          <div className={cx('text-[15px] font-semibold tabular-nums', confidenceColour)}>{confidencePct}%</div>
          <div className="text-[10.5px] uppercase tracking-[0.08em] text-ink-600">Confidence</div>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rf-card p-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Contact</p>
          <div className="space-y-1">
            <Field label="Name" value={resume.profile.fullName} ok={report.contact.name} />
            <Field label="Email" value={resume.profile.email} ok={report.contact.email} />
            <Field label="Phone" value={resume.profile.phone} ok={report.contact.phone} />
            <Field label="Location" value={resume.profile.location} ok={report.contact.location} />
            <Field
              label="Links"
              value={[resume.profile.linkedin, resume.profile.github, resume.profile.website].filter(Boolean).join(', ')}
              ok={report.contact.links > 0}
            />
          </div>
        </div>

        <div className="rf-card p-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Sections found</p>
          {report.sections.length === 0 ? (
            <p className="text-[11.5px] text-ink-500">No sections detected.</p>
          ) : (
            <div className="space-y-1">
              {report.sections.map((section) => (
                <div key={section.title + section.kind} className="flex items-center gap-2 text-[11.5px]">
                  <span className="h-1.5 w-1.5 flex-none rounded-full bg-blue-400/80" />
                  <span className="min-w-0 flex-1 truncate text-ink-300">{section.title}</span>
                  <span className="flex-none tabular-nums text-ink-500">
                    {section.entries}e · {section.bullets}b
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {report.warnings.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-amber-900/40 bg-amber-950/20 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-300/90">
            <AlertTriangle className="h-3 w-3" /> Check before you apply
          </p>
          {report.warnings.map((warning) => (
            <p key={warning} className="flex gap-1.5 text-[11.5px] leading-relaxed text-amber-100/70">
              <ScanLine className="mt-0.5 h-3 w-3 flex-none opacity-60" />
              <span>{warning}</span>
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-800 pt-3">
        <p className="text-[10.5px] text-ink-600">
          {empty
            ? 'Nothing could be read, so there is nothing to import.'
            : 'Imported as a new resume — your existing resumes stay untouched.'}
        </p>
        <div className="flex gap-2">
          <button type="button" className="rf-btn" onClick={onRetry}>Another file</button>
          <button type="button" className="rf-btn" onClick={onCancel}>Cancel</button>
          <button
            type="button"
            className={cx('rf-btn rf-btn-primary', empty && 'cursor-not-allowed opacity-40 hover:border-blue-600/70 hover:bg-blue-600')}
            onClick={onConfirm}
            disabled={empty}
          >
            <Check className="h-3.5 w-3.5" /> Import resume
          </button>
        </div>
      </div>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rf-card px-3 py-2">
      <div className="text-[15px] font-semibold tabular-nums text-ink-300">{value}</div>
      <div className="text-[10.5px] uppercase tracking-[0.08em] text-ink-600">{label}</div>
    </div>
  )
}

function Field({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-start gap-1.5 text-[11.5px]">
      <span
        className={cx(
          'mt-0.5 flex h-3.5 w-3.5 flex-none items-center justify-center rounded-full border',
          ok
            ? 'border-emerald-800 bg-emerald-950/50 text-emerald-400'
            : 'border-rose-800 bg-rose-950/40 text-rose-400',
        )}
      >
        {ok ? <Check className="h-2 w-2" /> : <X className="h-2 w-2" />}
      </span>
      <span className="w-14 flex-none text-ink-500">{label}</span>
      <span className="min-w-0 flex-1 truncate text-ink-300" title={value}>{value || '—'}</span>
    </div>
  )
}

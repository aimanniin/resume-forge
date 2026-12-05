import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown, Download, FileJson, FileText, Gauge, Plus, Printer, Save,
  Upload, Copy, Trash2, Pencil,
} from 'lucide-react'
import { useStore } from '../store/useStore'
import { analyseResume } from '../lib/ats'
import { exportDocx, exportJson, exportPlainText, parseImportedJson } from '../lib/exports'
import { cx, formatRelative } from '../lib/utils'
import { Modal, Segmented } from './ui'
import { ImportPdfModal } from './ImportPdfModal'

export function TopBar() {
  const resume = useStore((s) => s.active())
  const resumes = useStore((s) => s.resumes)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const lastSavedAt = useStore((s) => s.lastSavedAt)
  const result = useMemo(() => analyseResume(resume), [resume])

  const [resumeMenu, setResumeMenu] = useState(false)
  const [exportMenu, setExportMenu] = useState(false)
  const [pdfModal, setPdfModal] = useState(false)
  const [importPdfOpen, setImportPdfOpen] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) {
        setResumeMenu(false)
        setExportMenu(false)
      }
    }
    window.addEventListener('mousedown', onClick)
    return () => window.removeEventListener('mousedown', onClick)
  }, [])

  const scoreTone =
    result.score >= 85 ? 'text-emerald-300 border-emerald-800/60 bg-emerald-950/40'
      : result.score >= 70 ? 'text-amber-300 border-amber-800/60 bg-amber-950/30'
        : 'text-rose-300 border-rose-800/60 bg-rose-950/30'

  return (
    <header className="flex h-14 flex-none items-center gap-2 border-b border-ink-800/80 bg-ink-900/40 px-3" ref={menuRef}>
      <div className="mr-1 hidden items-center gap-2 pl-1 sm:flex">
        <div className="flex h-7 w-7 items-center justify-center rounded-md border border-ink-700 bg-gradient-to-br from-ink-800 to-ink-900 text-[11px] font-bold tracking-tight text-white">
          RF
        </div>
        <span className="text-[13px] font-semibold tracking-tight text-white">Resume Forge</span>
      </div>

      {/* Resume switcher */}
      <div className="relative ml-1">
        <button
          type="button"
          onClick={() => {
            setResumeMenu((v) => !v)
            setExportMenu(false)
          }}
          className="flex max-w-[240px] items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900/70 px-2.5 py-1.5 text-left transition hover:border-ink-700 hover:bg-ink-850"
        >
          <span className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-ink-300">{resume.label}</span>
            <span className="block text-[10px] text-ink-600">{resumes.length} resume{resumes.length > 1 ? 's' : ''}</span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 flex-none text-ink-500" />
        </button>

        {resumeMenu && (
          <div className="absolute left-0 top-full z-40 mt-1 w-[300px] overflow-hidden rounded-xl border border-ink-700 bg-ink-850 shadow-panel">
            <div className="max-h-64 overflow-y-auto p-1">
              {resumes.map((r) => (
                <div
                  key={r.id}
                  className={cx(
                    'group flex items-center gap-1 rounded-lg px-2 py-1.5 transition',
                    r.id === resume.id ? 'bg-ink-800' : 'hover:bg-ink-800/70',
                  )}
                >
                  {renaming === r.id ? (
                    <input
                      autoFocus
                      defaultValue={r.label}
                      onBlur={(e) => {
                        useStore.getState().renameResume(r.id, e.target.value.trim() || r.label)
                        setRenaming(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                        if (e.key === 'Escape') setRenaming(null)
                      }}
                      className="rf-input flex-1 px-1.5 py-0.5 text-[12px]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        useStore.getState().selectResume(r.id)
                        setResumeMenu(false)
                      }}
                      className="flex-1 truncate text-left text-[12px] text-ink-300"
                    >
                      {r.label}
                      {r.profile.fullName && <span className="ml-1 text-[10px] text-ink-600">· {r.profile.fullName}</span>}
                    </button>
                  )}
                  <button type="button" className="rf-icon-btn h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => setRenaming(r.id)} title="Rename">
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button type="button" className="rf-icon-btn h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => useStore.getState().duplicateResume(r.id)} title="Duplicate">
                    <Copy className="h-3 w-3" />
                  </button>
                  {resumes.length > 1 && (
                    <button
                      type="button"
                      className="rf-icon-btn h-6 w-6 opacity-0 hover:!text-rose-300 group-hover:opacity-100"
                      onClick={() => useStore.getState().deleteResume(r.id)}
                      title="Delete"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="border-t border-ink-800 p-1">
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-ink-300 transition hover:bg-ink-800"
                onClick={() => {
                  useStore.getState().newResume()
                  setResumeMenu(false)
                }}
              >
                <Plus className="h-3.5 w-3.5" /> New blank resume
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-ink-300 transition hover:bg-ink-800"
                onClick={() => {
                  setResumeMenu(false)
                  setImportPdfOpen(true)
                }}
              >
                <Upload className="h-3.5 w-3.5" /> Import CV from PDF
                <span className="ml-auto rounded border border-ink-700 px-1 py-px text-[9.5px] uppercase tracking-wide text-ink-500">
                  new
                </span>
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-ink-300 transition hover:bg-ink-800"
                onClick={() => importRef.current?.click()}
              >
                <FileJson className="h-3.5 w-3.5" /> Import from JSON
              </button>
            </div>
          </div>
        )}
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const resumeJson = parseImportedJson(await file.text())
            if (resumeJson) useStore.getState().importResume(resumeJson)
            e.target.value = ''
          }}
        />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden items-center gap-1 text-[10.5px] text-ink-600 lg:flex">
          <Save className="h-3 w-3" /> saved {formatRelative(lastSavedAt)}
        </span>

        <button
          type="button"
          onClick={() => setUi({ pane: ui.pane === 'ats' ? 'preview' : 'ats' })}
          className={cx(
            'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition',
            scoreTone,
          )}
          title="Open the ATS report"
        >
          <Gauge className="h-3.5 w-3.5" />
          <span className="tabular-nums">{result.score}</span>
          <span className="hidden opacity-70 sm:inline">ATS</span>
        </button>

        <Segmented
          value={ui.pane}
          onChange={(v) => setUi({ pane: v })}
          options={[
            { value: 'preview', label: 'Resume' },
            { value: 'ats', label: 'Report' },
          ]}
        />

        <button
          type="button"
          onClick={() => setImportPdfOpen(true)}
          className="rf-btn px-2.5 py-1.5 text-[11.5px]"
          title="Import an existing CV or resume from PDF"
        >
          <Upload className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Import PDF</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setExportMenu((v) => !v)
              setResumeMenu(false)
            }}
            className="rf-btn rf-btn-primary px-2.5 py-1.5 text-[11.5px]"
          >
            <Download className="h-3.5 w-3.5" />
            Export
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          {exportMenu && (
            <div className="absolute right-0 top-full z-40 mt-1 w-[268px] overflow-hidden rounded-xl border border-ink-700 bg-ink-850 p-1 shadow-panel">
              <MenuItem
                icon={<FileText className="h-3.5 w-3.5" />}
                title="PDF — print dialog"
                subtitle="Real text layer, ATS-safe"
                onClick={() => {
                  setExportMenu(false)
                  setPdfModal(true)
                }}
              />
              <MenuItem
                icon={<FileText className="h-3.5 w-3.5" />}
                title="Word .docx"
                subtitle="Best parser compatibility"
                onClick={() => {
                  setExportMenu(false)
                  void exportDocx(resume)
                }}
              />
              <MenuItem
                icon={<FileText className="h-3.5 w-3.5" />}
                title="Plain text .txt"
                subtitle="For pasting into ATS forms"
                onClick={() => {
                  setExportMenu(false)
                  exportPlainText(resume)
                }}
              />
              <MenuItem
                icon={<FileJson className="h-3.5 w-3.5" />}
                title="Backup .json"
                subtitle="Move between browsers"
                onClick={() => {
                  setExportMenu(false)
                  exportJson(resume)
                }}
              />
              <div className="my-1 border-t border-ink-800" />
              <MenuItem
                icon={<Printer className="h-3.5 w-3.5" />}
                title="Print preview"
                subtitle="Ctrl/Cmd + P"
                onClick={() => {
                  setExportMenu(false)
                  window.print()
                }}
              />
            </div>
          )}
        </div>
      </div>

      <ImportPdfModal open={importPdfOpen} onClose={() => setImportPdfOpen(false)} />

      <Modal open={pdfModal} onClose={() => setPdfModal(false)} title="Export as PDF">
        <ol className="space-y-2 text-[12.5px] leading-relaxed text-ink-400">
          <li className="flex gap-2"><span className="text-ink-600">1.</span> In the print dialog choose <b className="text-ink-300">Save as PDF</b>.</li>
          <li className="flex gap-2"><span className="text-ink-600">2.</span> Set <b className="text-ink-300">Margins → None</b>. Page margins are built into the document.</li>
          <li className="flex gap-2"><span className="text-ink-600">3.</span> Turn on <b className="text-ink-300">Background graphics</b> so accent rules print.</li>
          <li className="flex gap-2"><span className="text-ink-600">4.</span> Keep scale at <b className="text-ink-300">100%</b>. Do not “fit to page”.</li>
        </ol>
        <p className="mt-3 rounded-lg border border-ink-800 bg-ink-950/60 px-2.5 py-2 text-[11px] leading-relaxed text-ink-500">
          The print output is the same DOM you see in the preview — real text runs, no images and no canvas — so the
          ATS receives a clean text layer.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="rf-btn" onClick={() => setPdfModal(false)}>Cancel</button>
          <button
            type="button"
            className="rf-btn rf-btn-primary"
            onClick={() => {
              setPdfModal(false)
              setTimeout(() => window.print(), 120)
            }}
          >
            <Printer className="h-3.5 w-3.5" /> Open print dialog
          </button>
        </div>
      </Modal>
    </header>
  )
}

function MenuItem({
  icon, title, subtitle, onClick,
}: { icon: React.ReactNode; title: string; subtitle: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-ink-800"
    >
      <span className="mt-0.5 text-ink-500">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[12px] font-medium text-ink-300">{title}</span>
        <span className="block text-[10.5px] text-ink-600">{subtitle}</span>
      </span>
    </button>
  )
}

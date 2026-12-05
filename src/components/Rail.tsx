import { useState } from 'react'
import { FileText, HelpCircle, Palette, ShieldCheck } from 'lucide-react'
import { useStore } from '../store/useStore'
import { cx } from '../lib/utils'
import { Modal } from './ui'

export function Rail() {
  const panel = useStore((s) => s.ui.panel)
  const setUi = useStore((s) => s.setUi)
  const [help, setHelp] = useState(false)

  const item = (active: boolean) =>
    cx(
      'group flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 transition',
      active
        ? 'bg-ink-800/80 text-white'
        : 'text-ink-500 hover:bg-ink-850 hover:text-ink-300',
    )

  return (
    <nav className="flex w-[62px] flex-none flex-col items-center gap-1 border-r border-ink-800/80 bg-ink-900/40 py-2">
      <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 text-[12px] font-bold text-white shadow">
        RF
      </div>

      <button type="button" className={item(panel === 'content')} onClick={() => setUi({ panel: 'content' })} title="Content">
        <FileText className="h-4 w-4" />
        <span className="text-[9.5px] font-medium tracking-wide">Content</span>
      </button>
      <button type="button" className={item(panel === 'design')} onClick={() => setUi({ panel: 'design' })} title="Design">
        <Palette className="h-4 w-4" />
        <span className="text-[9.5px] font-medium tracking-wide">Design</span>
      </button>

      <div className="mt-auto flex flex-col items-center gap-1">
        <button type="button" className={item(false)} onClick={() => setHelp(true)} title="How this works">
          <HelpCircle className="h-4 w-4" />
          <span className="text-[9.5px] font-medium tracking-wide">Help</span>
        </button>
      </div>

      <Modal open={help} onClose={() => setHelp(false)} title="How Resume Forge works" wide>
        <div className="space-y-3 text-[12.5px] leading-relaxed text-ink-400">
          <p>
            Everything here is designed around one constraint: the file has to survive an Applicant Tracking System
            before a human ever reads it. That means single-column layout, real text (never images or canvas), standard
            section names, and no tables, text boxes, icons or header/footer regions.
          </p>
          <div>
            <h4 className="mb-1 text-[12px] font-semibold text-ink-300">What the score measures</h4>
            <ul className="list-inside list-disc space-y-0.5 text-[12px]">
              <li>Structure — headings a parser can file</li>
              <li>Achievement quality — action verbs, metrics, bullet length</li>
              <li>Keyword tailoring — weighted term match against your pasted job ad</li>
              <li>Contact parseability, formatting safety, and polish (typos, clichés, dates)</li>
            </ul>
          </div>
          <div>
            <h4 className="mb-1 text-[12px] font-semibold text-ink-300">What ATS needs</h4>
            <p>
              Four sections do the filing: <b className="text-ink-300">Professional Summary, Experience,
              Education and Skills</b>. They are listed at the top of Content as an always-on checklist, so if you
              remove one it stays visible as "missing" with an Add button. Deleting them asks first and offers Hide
              instead — hiding keeps the section out of the PDF but leaves it here. Empty sections never print.
            </p>
          </div>
          <div>
            <h4 className="mb-1 text-[12px] font-semibold text-ink-300">Writing the summary</h4>
            <p>
              On the Professional Summary section, <b className="text-ink-300">Write it for me</b> builds options from
              what your resume already says: your years of experience, the skills in your headline and skill groups,
              the skills your target job description asks for, and your strongest measured bullet. Pick a style,
              toggle which skills to feature, and insert the one you like. Every figure comes from your own bullets —
              nothing is invented, and nothing leaves the browser.
            </p>
          </div>
          <div>
            <h4 className="mb-1 text-[12px] font-semibold text-ink-300">Importing an existing resume</h4>
            <p>
              Use <b className="text-ink-300">Import PDF</b> to upload a CV you already have. The text is read in
              your browser, split into sections, and shown to you for review before anything is saved. Two-column
              PDFs get merged into one column; scanned PDFs have no text layer and need OCR first.
            </p>
          </div>
          <div>
            <h4 className="mb-1 text-[12px] font-semibold text-ink-300">Export guidance</h4>
            <p>
              <b className="text-ink-300">DOCX</b> is the most reliably parsed format at large employers.
              <b className="text-ink-300"> PDF</b> from the print dialog keeps a true text layer. Avoid scanned or
              image-based PDFs entirely.
            </p>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-emerald-900/40 bg-emerald-950/20 px-2.5 py-2 text-[11.5px] text-emerald-200/80">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 flex-none" />
            <span>
              Your resume never leaves this browser. Everything is stored in localStorage and exports are generated
              locally — there is no account, no upload and no telemetry.
            </span>
          </div>
          <p className="text-[11px] text-ink-600">
            Shortcuts: Ctrl/Cmd+P prints · Ctrl/Cmd+S downloads a JSON backup · Esc closes dialogs.
          </p>
        </div>
      </Modal>
    </nav>
  )
}

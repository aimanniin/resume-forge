import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, Minus, Plus, Printer } from 'lucide-react'
import { useStore } from '../../store/useStore'
import { ResumeDocument, pageSize } from '../ResumeDocument'
import { estimatePages } from '../../lib/ats'

const MM_PX = 96 / 25.4

export function PreviewPane() {
  const resume = useStore((s) => s.active())
  const zoom = useStore((s) => s.ui.zoom)
  const setUi = useStore((s) => s.setUi)
  const scrollRef = useRef<HTMLDivElement>(null)
  const docRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(0.8)
  const [docHeight, setDocHeight] = useState(0)

  const page = pageSize(resume.theme)
  const pageWpx = page.w * MM_PX
  const pageHpx = page.h * MM_PX
  const pages = useMemo(() => estimatePages(resume), [resume])
  const scale = zoom === 'fit' ? fit : zoom

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const update = () => {
      const available = el.clientWidth - 56
      setFit(Math.min(1.25, Math.max(0.3, available / pageWpx)))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [pageWpx])

  useEffect(() => {
    const el = docRef.current
    if (!el) return
    const update = () => setDocHeight(el.getBoundingClientRect().height / scale)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [scale, resume])

  const rules = docHeight > pageHpx * 1.02
    ? Array.from({ length: Math.ceil(docHeight / pageHpx) - 1 }, (_, i) => (i + 1) * pageHpx)
    : []

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 flex-none items-center gap-2 border-b border-ink-800/80 px-3">
        <div className="flex items-center gap-1 rounded-md border border-ink-800 bg-ink-900/60 px-1 py-0.5">
          <button type="button" className="rf-icon-btn h-6 w-6" onClick={() => setUi({ zoom: Math.max(0.4, (zoom === 'fit' ? fit : zoom) - 0.1) })} title="Zoom out">
            <Minus className="h-3 w-3" />
          </button>
          <button
            type="button"
            className="min-w-[44px] rounded px-1 text-[11px] tabular-nums text-ink-400 hover:text-white"
            onClick={() => setUi({ zoom: 'fit' })}
            title="Zoom to fit"
          >
            {Math.round(scale * 100)}%
          </button>
          <button type="button" className="rf-icon-btn h-6 w-6" onClick={() => setUi({ zoom: Math.min(2, (zoom === 'fit' ? fit : zoom) + 0.1) })} title="Zoom in">
            <Plus className="h-3 w-3" />
          </button>
        </div>
        <button type="button" className="rf-btn px-2 py-1 text-[11px]" onClick={() => setUi({ zoom: 'fit' })}>
          <Maximize2 className="h-3 w-3" /> Fit
        </button>
        <div className="ml-1 flex items-center gap-2 text-[11px] text-ink-500">
          <span className="rounded border border-ink-800 bg-ink-900/60 px-1.5 py-0.5 tabular-nums">
            {resume.theme.pageSize} · {pages >= 1.95 ? '2 pages' : pages > 1.15 ? `≈${pages} pages` : '1 page'}
          </span>
          {pages > 2.1 && (
            <span className="text-amber-400/90">Long — recruiters prefer ≤2 pages</span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden text-[10.5px] text-ink-600 md:block">Everything here is real text — selectable, copyable, parseable.</span>
          <button type="button" className="rf-btn px-2 py-1 text-[11px]" onClick={() => window.print()}>
            <Printer className="h-3 w-3" /> Print
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto bg-ink-950 p-7">
        <div className="mx-auto" style={{ width: pageWpx * scale, height: Math.max(pageHpx, docHeight) * scale }}>
          <div
            ref={docRef}
            className="origin-top-left bg-white shadow-page"
            style={{ width: pageWpx, transform: `scale(${scale})`, position: 'relative' }}
          >
            <ResumeDocument resume={resume} />
            {rules.map((top, i) => (
              <div key={top} className="rf-page-rule" style={{ top }} data-label={`page ${i + 2} - estimated break`} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function PrintPortal() {
  const resume = useStore((s) => s.active())
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const page = pageSize(resume.theme)

  useEffect(() => {
    setTarget(document.getElementById('print-area'))
  }, [])

  useEffect(() => {
    document.title = resume.profile.fullName ? `${resume.profile.fullName} — Resume` : 'Resume'
  }, [resume.profile.fullName])

  useEffect(() => {
    const id = 'rf-page-style'
    let el = document.getElementById(id) as HTMLStyleElement | null
    if (!el) {
      el = document.createElement('style')
      el.id = id
      document.head.appendChild(el)
    }
    el.textContent = `@page { size: ${page.w}mm ${page.h}mm; margin: ${resume.theme.marginY}mm ${resume.theme.marginX}mm; }`
  }, [page.w, page.h, resume.theme.marginX, resume.theme.marginY])

  if (!target) return null
  return createPortal(<ResumeDocument resume={resume} mode="print" />, target)
}


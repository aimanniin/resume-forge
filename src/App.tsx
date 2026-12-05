import { useEffect } from 'react'
import { Rail } from './components/Rail'
import { TopBar } from './components/TopBar'
import { ContentPanel } from './components/editor/ContentPanel'
import { DesignPanel } from './components/editor/DesignPanel'
import { PreviewPane, PrintPortal } from './components/preview/PreviewPane'
import { AtsPanel } from './components/ats/AtsPanel'
import { useStore } from './store/useStore'
import { exportJson } from './lib/exports'

export default function App() {
  const panel = useStore((s) => s.ui.panel)
  const pane = useStore((s) => s.ui.pane)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey
      if (!meta) return
      if (e.key.toLowerCase() === 's') {
        e.preventDefault()
        exportJson(useStore.getState().active())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const onBeforePrint = () => {
      // Ensure the print overlay has a clean page box on every print.
      document.body.dataset.printing = 'true'
    }
    const onAfterPrint = () => {
      delete document.body.dataset.printing
    }
    window.addEventListener('beforeprint', onBeforePrint)
    window.addEventListener('afterprint', onAfterPrint)
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint)
      window.removeEventListener('afterprint', onAfterPrint)
    }
  }, [])

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <Rail />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="h-[44vh] w-full flex-none overflow-y-auto border-b border-ink-800/80 bg-ink-900/20 lg:h-auto lg:w-[400px] lg:border-b-0 lg:border-r">
            {panel === 'content' ? <ContentPanel /> : <DesignPanel />}
          </aside>
          <main className="min-h-0 min-w-0 flex-1 bg-ink-950">
            {pane === 'preview' ? <PreviewPane /> : <AtsPanel />}
          </main>
        </div>
      </div>
      <PrintPortal />
    </div>
  )
}

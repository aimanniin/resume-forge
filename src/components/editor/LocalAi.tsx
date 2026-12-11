import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, Cpu, Plug, Settings2, Sparkles } from 'lucide-react'
import {
  AiError, aiBullets, checkAi, MODEL_SUGGESTIONS, ORIGIN_HINT, trimBase,
  type AiBullet, type AiStatus, type BulletContext,
} from '../../lib/ai'
import { useAiStore } from '../../store/aiStore'
import { cx } from '../../lib/utils'

/** Shared probe: run on demand, and once whenever the address or model changes. */
export function useProbe() {
  const settings = useAiStore()
  const [checking, setChecking] = useState(false)

  const check = useCallback(async () => {
    if (!settings.enabled) return
    setChecking(true)
    try {
      const status = await checkAi({
        enabled: settings.enabled,
        baseUrl: settings.baseUrl,
        model: settings.model,
        apiKey: settings.apiKey,
      })
      useAiStore.getState().setStatus(status)
    } finally {
      setChecking(false)
    }
  }, [settings.enabled, settings.baseUrl, settings.model, settings.apiKey])

  useEffect(() => {
    if (!settings.enabled) return
    if (settings.status) return
    void check()
  }, [check, settings.enabled, settings.status])

  return { status: settings.status, checking, check }
}

const DOT: Record<AiStatus['state'], string> = {
  ready: 'bg-emerald-400',
  'no-model': 'bg-amber-400',
  offline: 'bg-ink-600',
  unauthorised: 'bg-amber-400',
  error: 'bg-red-400',
}

function StatusLine({ status, checking }: { status: AiStatus | null; checking: boolean }) {
  const text = checking
    ? 'Looking for a model on this machine…'
    : status?.message ?? 'Not checked yet.'
  const tone =
    status?.state === 'ready'
      ? 'text-emerald-300/80'
      : status && status.state !== 'offline'
        ? 'text-amber-300/80'
        : 'text-ink-500'

  return (
    <p className={cx('flex gap-1.5 text-[10px] leading-relaxed', tone)}>
      <span
        className={cx('mt-[3px] h-1.5 w-1.5 flex-none rounded-full', checking ? 'bg-blue-400' : DOT[status?.state ?? 'offline'])}
      />
      <span className="min-w-0 flex-1">{text}</span>
    </p>
  )
}

/**
 * Settings for the local model. Collapsed by default: the feature is meant to
 * work the moment Ollama is running, without anyone reading a config screen.
 */
export function AiSettings() {
  const store = useAiStore()
  const [open, setOpen] = useState(false)
  const { status, checking, check } = useProbe()
  const models = status?.models?.length ? status.models : MODEL_SUGGESTIONS

  return (
    <div className="rounded-lg border border-ink-800 bg-ink-950/40 px-2 py-1.5">
      <div className="flex items-center gap-1.5">
        <Cpu className="h-3 w-3 flex-none text-ink-500" />
        <span className="flex-1 text-[10.5px] font-medium text-ink-300">
          Local AI
          <span className="ml-1 font-normal text-ink-600">
            {store.enabled ? 'on — nothing leaves this machine' : 'off'}
          </span>
        </span>
        <button
          type="button"
          className={cx(
            'rounded-full border px-1.5 py-0.5 text-[9.5px] transition',
            store.enabled
              ? 'border-emerald-800/60 bg-emerald-950/40 text-emerald-300/90'
              : 'border-ink-700 text-ink-500 hover:text-ink-300',
          )}
          onClick={() => store.patch({ enabled: !store.enabled })}
          title={store.enabled ? 'Turn the local model off' : 'Turn the local model on'}
        >
          {store.enabled ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          className="rf-icon-btn"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          title="Local model settings"
        >
          <Settings2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-1">
        <StatusLine status={status} checking={checking} />
      </div>

      {open && (
        <div className="mt-1.5 space-y-1.5 border-t border-ink-800/70 pt-1.5">
          <label className="block">
            <span className="mb-0.5 block text-[9.5px] uppercase tracking-[0.06em] text-ink-600">Model</span>
            <div className="flex gap-1">
              <select
                className="rf-input flex-1 px-2 py-1 text-[11px]"
                value={models.includes(store.model) ? store.model : ''}
                onChange={(e) => {
                  store.patch({ model: e.target.value })
                  store.setStatus(null)
                }}
              >
                {!models.includes(store.model) && <option value="">{store.model || 'pick one'}</option>}
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <button type="button" className="rf-btn px-1.5 py-0.5 text-[10px]" onClick={() => void check()} disabled={checking}>
                <Plug className="h-3 w-3" /> {checking ? 'Checking' : 'Check'}
              </button>
            </div>
          </label>

          <label className="block">
            <span className="mb-0.5 block text-[9.5px] uppercase tracking-[0.06em] text-ink-600">Server</span>
            <input
              className="rf-input px-2 py-1 text-[11px]"
              value={store.baseUrl}
              spellCheck={false}
              onChange={(e) => store.patch({ baseUrl: e.target.value })}
              onBlur={() => {
                store.patch({ baseUrl: trimBase(store.baseUrl) })
                store.setStatus(null)
              }}
              aria-label="Model server address"
            />
          </label>

          <label className="block">
            <span className="mb-0.5 block text-[9.5px] uppercase tracking-[0.06em] text-ink-600">
              API key <span className="normal-case tracking-normal text-ink-700">— leave empty for a local model</span>
            </span>
            <input
              className="rf-input px-2 py-1 text-[11px]"
              type="password"
              value={store.apiKey}
              placeholder="not needed for Ollama"
              onChange={(e) => store.patch({ apiKey: e.target.value })}
              aria-label="API key"
            />
          </label>

          <p className="text-[9.5px] leading-relaxed text-ink-600">
            Ollama blocks other browser origins by default. If the check says nothing answered, start it as{' '}
            <code className="select-all text-ink-400">{ORIGIN_HINT}</code>. The key, if you set one, is kept in this
            browser only — never in the resume or the export.
          </p>
        </div>
      )}
    </div>
  )
}

/**
 * The AI half of the Rephrase tab. Deliberately sits beside the rule-based
 * rewriter rather than replacing it: when no model is running, the deterministic
 * path still works and this panel simply reports why.
 */
export function AiRephrase({
  input,
  context,
  onAdd,
}: {
  input: string
  context: BulletContext
  onAdd: (text: string) => void
}) {
  const enabled = useAiStore((s) => s.enabled)
  const { status } = useProbe()
  const [busy, setBusy] = useState(false)
  const [bullets, setBullets] = useState<AiBullet[]>([])
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => () => abort.current?.abort(), [])

  const ready = enabled && (!status || status.state === 'ready')

  const run = async () => {
    if (!input.trim() || busy) return
    setBusy(true)
    setError(null)
    setBullets([])
    const controller = new AbortController()
    abort.current = controller
    try {
      const state = useAiStore.getState()
      const next = await aiBullets(
        input,
        context,
        {
          settings: { enabled: state.enabled, baseUrl: state.baseUrl, model: state.model, apiKey: state.apiKey },
          signal: controller.signal,
        },
      )
      setBullets(next)
    } catch (err) {
      const kind = err instanceof AiError ? err.kind : 'error'
      setError(err instanceof Error ? err.message : 'The local model failed.')
      if (kind === 'offline' || kind === 'no-model' || kind === 'unauthorised') {
        useAiStore.getState().setStatus(null)
      }
    } finally {
      if (abort.current === controller) abort.current = null
      setBusy(false)
    }
  }

  if (!enabled) return null

  return (
    <div className="space-y-1.5 rounded-lg border border-ink-800 bg-ink-950/40 px-2 py-1.5">
      <div className="flex items-center gap-1.5">
        <Cpu className="h-3 w-3 flex-none text-blue-400" />
        <span className="flex-1 text-[10.5px] font-medium text-ink-300">
          Local model
          <span className="ml-1 font-normal text-ink-600">{ready ? 'ready' : 'not ready'}</span>
        </span>
        {busy && (
          <button type="button" className="rf-btn px-1.5 py-0.5 text-[10px]" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        )}
      </div>

      <button
        type="button"
        disabled={!input.trim() || busy || !ready}
        onClick={() => void run()}
        className="rf-btn w-full py-1 text-[11px] disabled:opacity-40"
        title={ready ? 'Ask the local model for three bullets' : 'Start Ollama, then check the settings below'}
      >
        <Sparkles className="h-3 w-3" /> {busy ? 'Thinking locally…' : 'Rewrite with the local model'}
      </button>
      <p className="text-[9.5px] leading-relaxed text-ink-600">
        Same input, three more angles. A number the model invents is flagged, not inserted.
      </p>

      {error && (
        <div className="flex gap-1.5 rounded-lg border border-red-900/50 bg-red-950/25 px-2 py-1.5">
          <AlertTriangle className="mt-0.5 h-3 w-3 flex-none text-red-400" />
          <span className="min-w-0 flex-1 text-[10px] leading-relaxed text-red-200/90">{error}</span>
        </div>
      )}

      {bullets.length > 0 && (
        <div className="space-y-1">
          {bullets.map((bullet, i) => (
            <div key={i} className="group rounded-lg border border-ink-800 bg-ink-950/60 px-2 py-1.5">
              <div className="flex items-start gap-1.5">
                <p className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-ink-200">{bullet.text}</p>
                <button
                  type="button"
                  className="rf-btn rf-btn-primary flex-none px-1.5 py-0.5 text-[10px]"
                  onClick={() => onAdd(bullet.text)}
                  title="Add this bullet"
                >
                  <Check className="h-3 w-3" /> Add
                </button>
              </div>
              {bullet.notes.map((note) => (
                <p key={note} className="mt-0.5 text-[9.5px] leading-relaxed text-amber-300/70">
                  {note}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

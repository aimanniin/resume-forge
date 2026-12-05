import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { cx } from '../lib/utils'

export function Field({
  label, hint, children, className,
}: { label?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="rf-label">{label}</span>}
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-snug text-ink-500">{hint}</span>}
    </label>
  )
}

export function TextInput({
  value, onChange, placeholder, type = 'text', inputMode, spellCheck,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  inputMode?: 'text' | 'email' | 'tel' | 'url' | 'numeric'
  spellCheck?: boolean
}) {
  return (
    <input
      className="rf-input"
      type={type}
      inputMode={inputMode}
      spellCheck={spellCheck}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

export function TextArea({
  value, onChange, placeholder, rows = 3, minHeight,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
  minHeight?: number
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    // +2 accounts for the top/bottom border in border-box sizing, which would
    // otherwise leave a 2px overflow and a permanent scrollbar.
    el.style.height = `${Math.min(440, Math.max(minHeight ?? 64, el.scrollHeight + 2))}px`
  }, [value, minHeight])
  return (
    <textarea
      ref={ref}
      className="rf-textarea"
      rows={rows}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

export function Select<T extends string>({
  value, onChange, options,
}: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="relative">
      <select
        className="rf-input appearance-none pr-8"
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-ink-850">
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-500" />
    </div>
  )
}

export function Toggle({
  checked, onChange, label, hint,
}: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-start gap-3 py-1.5 text-left"
    >
      <span
        className={cx(
          'mt-0.5 flex h-[18px] w-[30px] flex-none items-center rounded-full border transition',
          checked ? 'border-blue-500/70 bg-blue-600' : 'border-ink-700 bg-ink-800',
        )}
      >
        <span
          className={cx(
            'h-3 w-3 rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-[15px]' : 'translate-x-[3px]',
          )}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-[12.5px] font-medium text-ink-300">{label}</span>
        {hint && <span className="block text-[11px] leading-snug text-ink-500">{hint}</span>}
      </span>
    </button>
  )
}

export function Slider({
  label, value, min, max, step = 1, unit = '', onChange, hint,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  onChange: (v: number) => void
  hint?: string
}) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-500">{label}</span>
        <span className="font-mono text-[11px] text-ink-300">
          {step < 0.1 ? value.toFixed(2) : step < 1 ? value.toFixed(1) : Math.round(value)}{unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-ink-700 outline-none
          [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none
          [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2
          [&::-webkit-slider-thumb]:border-ink-900 [&::-webkit-slider-thumb]:bg-blue-400
          [&::-webkit-slider-thumb]:shadow [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5
          [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink-900
          [&::-moz-range-thumb]:bg-blue-400"
        style={{ background: `linear-gradient(90deg, #3b82f6 ${pct}%, #2a303a ${pct}%)` }}
      />
      {hint && <p className="mt-1 text-[11px] text-ink-500">{hint}</p>}
    </div>
  )
}

export function ColorField({
  label, value, onChange, swatches,
}: { label: string; value: string; onChange: (v: string) => void; swatches?: string[] }) {
  return (
    <div>
      <span className="rf-label">{label}</span>
      <div className="flex items-center gap-2">
        <label className="relative h-8 w-8 flex-none cursor-pointer overflow-hidden rounded-md border border-ink-700">
          <span className="absolute inset-0" style={{ background: value }} />
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <input
          className="rf-input font-mono text-[11.5px] uppercase"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
        />
      </div>
      {swatches && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {swatches.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange(s)}
              title={s}
              className={cx(
                'h-5 w-5 rounded-full border transition hover:scale-110',
                value.toLowerCase() === s.toLowerCase() ? 'border-white ring-2 ring-blue-400/50' : 'border-ink-700',
              )}
              style={{ background: s }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function Segmented<T extends string>({
  value, onChange, options, className,
}: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; className?: string }) {
  return (
    <div className={cx('rf-seg', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" data-active={value === o.value} onClick={() => onChange(o.value)} title={o.title}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Panel({
  title, subtitle, children, right, defaultOpen = true, dense,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  right?: ReactNode
  defaultOpen?: boolean
  dense?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rf-card overflow-hidden">
      <div className={cx('flex items-center gap-2', dense ? 'px-3 py-2' : 'px-3.5 py-2.5')}>
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <ChevronDown className={cx('h-3.5 w-3.5 flex-none text-ink-500 transition-transform', !open && '-rotate-90')} />
          <span className="min-w-0">
            <span className="block truncate text-[12.5px] font-semibold text-ink-300">{title}</span>
            {subtitle && <span className="block truncate text-[11px] text-ink-500">{subtitle}</span>}
          </span>
        </button>
        {right}
      </div>
      {open && <div className={cx('border-t border-ink-800/80', dense ? 'px-3 py-2.5' : 'px-3.5 py-3')}>{children}</div>}
    </div>
  )
}

export function Modal({
  open, onClose, title, children, wide,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className={cx(
          'rf-card w-full animate-fade-in overflow-y-auto bg-ink-900 p-5 shadow-panel',
          'max-h-[88vh]',
          wide ? 'max-w-2xl' : 'max-w-md',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-4">
          <h3 className="text-[14px] font-semibold text-white">{title}</h3>
          <button type="button" className="rf-icon-btn" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'accent' }) {
  const tones = {
    neutral: 'border-ink-700 bg-ink-850 text-ink-400',
    good: 'border-emerald-900/60 bg-emerald-950/50 text-emerald-300',
    warn: 'border-amber-900/60 bg-amber-950/40 text-amber-300',
    bad: 'border-rose-900/60 bg-rose-950/40 text-rose-300',
    accent: 'border-blue-900/60 bg-blue-950/40 text-blue-300',
  }
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium', tones[tone])}>
      {children}
    </span>
  )
}

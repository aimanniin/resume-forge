import { useMemo } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import type { FontId, HeadingStyle, Resume, TemplateId, Theme } from '../../types'
import { DEFAULT_THEME, FONTS, TEMPLATES, TEMPLATE_THEME, sampleResume } from '../../lib/defaults'
import { useStore } from '../../store/useStore'
import { cx } from '../../lib/utils'
import { ColorField, Field, Panel, Segmented, Select, Slider, Toggle } from '../ui'
import { ResumeDocument } from '../ResumeDocument'

const ACCENTS = ['#1e3a5f', '#1d4ed8', '#0f766e', '#7c2d12', '#4c1d95', '#111827', '#9f1239', '#334155']

export function DesignPanel() {
  const resume = useStore((s) => s.active())
  const patchTheme = useStore((s) => s.patchTheme)
  const applyTemplate = useStore((s) => s.applyTemplate)
  const resetTheme = useStore((s) => s.resetTheme)
  const t = resume.theme

  return (
    <div className="flex flex-col gap-2.5 p-3.5 pb-10">
      <Panel
        title="Template"
        subtitle={TEMPLATES.find((x) => x.id === t.template)?.name}
        right={
          <button type="button" className="rf-icon-btn" onClick={resetTheme} title="Reset all design settings">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          {TEMPLATES.map((tpl) => (
            <TemplateCard
              key={tpl.id}
              id={tpl.id}
              name={tpl.name}
              blurb={tpl.blurb}
              active={t.template === tpl.id}
              onSelect={() => applyTemplate(tpl.id)}
            />
          ))}
        </div>
        <p className="mt-2 rounded-md border border-emerald-900/40 bg-emerald-950/20 px-2 py-1.5 text-[10.5px] leading-relaxed text-emerald-300/80">
          Every template is single-column with real text, no tables and no icons — the three things that break ATS
          parsing most often.
        </p>
      </Panel>

      <Panel title="Typography" subtitle={`${FONTS.find((f) => f.id === t.font)?.label} · ${t.fontSize}pt`}>
        <div className="space-y-3">
          <Field label="Typeface" hint={FONTS.find((f) => f.id === t.font)?.note}>
            <div className="relative">
              <select
                className="rf-input appearance-none pr-8"
                value={t.font}
                onChange={(e) => patchTheme({ font: e.target.value as FontId })}
                style={{ fontFamily: FONTS.find((f) => f.id === t.font)?.stack }}
              >
                {FONTS.map((f) => (
                  <option key={f.id} value={f.id} style={{ fontFamily: f.stack }}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </Field>
          <Slider label="Body size" value={t.fontSize} min={8.5} max={13} step={0.25} unit="pt" onChange={(v) => patchTheme({ fontSize: v })} />
          <Slider label="Line height" value={t.lineHeight} min={1.1} max={1.7} step={0.01} onChange={(v) => patchTheme({ lineHeight: v })} />
          <Slider label="Name size" value={t.nameSize} min={16} max={36} step={0.5} unit="pt" onChange={(v) => patchTheme({ nameSize: v })} />
          <Slider label="Section heading size" value={t.headingSize} min={8} max={14} step={0.25} unit="pt" onChange={(v) => patchTheme({ headingSize: v })} />
          <div>
            <span className="rf-label">Heading style</span>
            <Segmented
              className="flex w-full"
              value={t.headingStyle}
              onChange={(v) => patchTheme({ headingStyle: v as HeadingStyle })}
              options={[
                { value: 'rule', label: 'Rule' },
                { value: 'underline', label: 'Under' },
                { value: 'bar', label: 'Bar' },
                { value: 'block', label: 'Block' },
                { value: 'smallcaps', label: 'Caps' },
                { value: 'plain', label: 'Plain' },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Heading case">
              <Select
                value={t.headingCase}
                onChange={(v) => patchTheme({ headingCase: v })}
                options={[
                  { value: 'upper', label: 'UPPERCASE' },
                  { value: 'title', label: 'Title Case' },
                  { value: 'none', label: 'As typed' },
                ]}
              />
            </Field>
            <Field label="Date format">
              <Select
                value={t.dateFormat}
                onChange={(v) => patchTheme({ dateFormat: v })}
                options={[
                  { value: 'MMM YYYY', label: 'Mar 2021' },
                  { value: 'MMMM YYYY', label: 'March 2021' },
                  { value: 'MM/YYYY', label: '03/2021' },
                  { value: 'YYYY.MM', label: '2021.03' },
                  { value: 'YYYY', label: '2021' },
                ]}
              />
            </Field>
          </div>
          <Slider label="Name letter-spacing" value={t.nameLetterSpacing} min={0} max={0.16} step={0.005} unit="em" onChange={(v) => patchTheme({ nameLetterSpacing: v })} />
        </div>
      </Panel>

      <Panel title="Page & spacing" subtitle={`${t.pageSize === 'A4' ? '210 × 297mm' : '8.5 × 11in'}`}>
        <div className="space-y-3">
          <Field label="Paper size">
            <Segmented
              className="flex w-full"
              value={t.pageSize}
              onChange={(v) => patchTheme({ pageSize: v })}
              options={[
                { value: 'A4', label: 'A4 · 210 × 297mm' },
                { value: 'LETTER', label: 'US Letter' },
              ]}
            />
          </Field>
          <Slider label="Side margins" value={t.marginX} min={8} max={30} step={0.5} unit="mm" onChange={(v) => patchTheme({ marginX: v })} />
          <Slider label="Top / bottom margins" value={t.marginY} min={6} max={30} step={0.5} unit="mm" onChange={(v) => patchTheme({ marginY: v })} />
          <Slider label="Gap between sections" value={t.sectionGap} min={3} max={20} step={0.5} unit="pt" onChange={(v) => patchTheme({ sectionGap: v })} />
          <Slider label="Gap between entries" value={t.entryGap} min={0} max={14} step={0.5} unit="pt" onChange={(v) => patchTheme({ entryGap: v })} />
          <Slider label="Gap between bullets" value={t.bulletGap} min={0} max={8} step={0.5} unit="pt" onChange={(v) => patchTheme({ bulletGap: v })} />
        </div>
      </Panel>

      <Panel title="Colour">
        <div className="space-y-3">
          <ColorField label="Accent" value={t.accent} onChange={(v) => patchTheme({ accent: v })} swatches={ACCENTS} />
          <div className="grid grid-cols-2 gap-2">
            <ColorField label="Body text" value={t.textColor} onChange={(v) => patchTheme({ textColor: v })} />
            <ColorField label="Secondary text" value={t.mutedColor} onChange={(v) => patchTheme({ mutedColor: v })} />
          </div>
          <ColorField
            label="Paper"
            value={t.paperTint}
            onChange={(v) => patchTheme({ paperTint: v })}
            swatches={['#ffffff', '#fdfdfb', '#fbfaf7', '#f7f7f5', '#f6f7f9']}
          />
          <p className="text-[10.5px] leading-relaxed text-ink-500">
            Keep paper white for online applications. A tinted page can print muddy and some parsers ignore it.
          </p>
        </div>
      </Panel>

      <Panel title="Header & details" defaultOpen={false}>
        <div className="space-y-1">
          <Field label="Header alignment">
            <Segmented
              className="flex w-full"
              value={t.headerAlign}
              onChange={(v) => patchTheme({ headerAlign: v })}
              options={[
                { value: 'left', label: 'Left aligned' },
                { value: 'center', label: 'Centred' },
              ]}
            />
          </Field>
          <div className="mt-2 space-y-0.5">
            <Toggle checked={t.showHeadline} onChange={(v) => patchTheme({ showHeadline: v })} label="Show headline under name" />
            <Toggle checked={t.uppercaseName} onChange={(v) => patchTheme({ uppercaseName: v })} label="Uppercase name" />
            <Toggle checked={t.accentHeadings} onChange={(v) => patchTheme({ accentHeadings: v })} label="Accent-coloured section headings" />
            <Toggle checked={t.boldTitles} onChange={(v) => patchTheme({ boldTitles: v })} label="Bold job and degree titles" />
            <Toggle checked={t.italicMeta} onChange={(v) => patchTheme({ italicMeta: v })} label="Italic company / institution" />
            <Toggle checked={t.contactWrap} onChange={(v) => patchTheme({ contactWrap: v })} label="Comfortable contact spacing" />
          </div>
          <Field label="Bullet marker">
            <Segmented
              className="mt-1 flex w-full"
              value={t.bullet}
              onChange={(v) => patchTheme({ bullet: v })}
              options={[
                { value: 'disc', label: '• Disc' },
                { value: 'dash', label: '– Dash' },
                { value: 'square', label: '▪ Square' },
                { value: 'none', label: 'None' },
              ]}
            />
          </Field>
        </div>
      </Panel>
    </div>
  )
}

function TemplateCard({
  id, name, blurb, active, onSelect,
}: { id: TemplateId; name: string; blurb: string; active: boolean; onSelect: () => void }) {
  const mini: Resume = useMemo(() => miniResume(id), [id])
  return (
    <button
      type="button"
      onClick={onSelect}
      title={blurb}
      className={cx(
        'group relative overflow-hidden rounded-lg border text-left transition',
        active ? 'border-blue-500/70 ring-2 ring-blue-500/20' : 'border-ink-800 hover:border-ink-600',
      )}
    >
      <div className="h-[104px] overflow-hidden bg-white">
        <div style={{ width: 794, transform: 'scale(0.158)', transformOrigin: 'top left', pointerEvents: 'none' }}>
          <ResumeDocument resume={mini} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-1 border-t border-ink-800 bg-ink-900/80 px-2 py-1.5">
        <span className="text-[11.5px] font-medium text-ink-300">{name}</span>
        {active && <Check className="h-3 w-3 text-blue-400" />}
      </div>
    </button>
  )
}

function miniResume(id: TemplateId): Resume {
  const base = sampleResume()
  const theme: Theme = { ...DEFAULT_THEME, ...TEMPLATE_THEME[id], template: id }
  return {
    ...base,
    theme,
    sections: base.sections.slice(0, 3),
    profile: { ...base.profile, extras: [] },
  }
}

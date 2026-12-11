import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown, ArrowUp, ChevronDown, Copy, Eye, EyeOff, Lightbulb, Plus, Sparkles,
  Trash2, Wand2, X,
} from 'lucide-react'
import type { Entry, Section, SectionKind } from '../../types'
import { SECTION_PRESETS } from '../../lib/defaults'
import { analyseBullet, normaliseDateInput, splitBullets, suggestRewrite } from '../../lib/coach'
import { useStore, SECTION_KIND_LABEL } from '../../store/useStore'
import { cx } from '../../lib/utils'
import { Field, Panel, TextArea, TextInput, Toggle } from '../ui'
import { SummaryWriter } from './SummaryWriter'
import { BulletIdeas, type BulletTab } from './BulletIdeas'
import { StructureCheck } from './StructureCheck'
import { coreFor, isCore } from '../../lib/structure'

const ADDABLE: SectionKind[] = [
  'summary', 'experience', 'education', 'skills', 'projects',
  'certifications', 'awards', 'publications', 'languages', 'custom',
]

export function ContentPanel() {
  const resume = useStore((s) => s.active())
  const addSection = useStore((s) => s.addSection)
  const restoreCore = useStore((s) => s.restoreCore)
  const [adding, setAdding] = useState(false)

  const present = new Set(resume.sections.map((s) => s.kind))

  return (
    <div className="flex flex-col gap-2.5 p-3.5">
      <ProfileCard />

      <StructureCheck resume={resume} />

      {resume.sections.length === 0 && (
        <div className="rf-card p-3">
          <p className="text-[12px] font-semibold text-ink-300">This resume has no sections</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">
            ATS software files a resume by its section headings. Without Summary, Experience, Education and Skills
            there is nothing to parse and the score stays near zero.
          </p>
          <button type="button" className="rf-btn rf-btn-primary mt-2 w-full" onClick={() => restoreCore()}>
            <Plus className="h-3.5 w-3.5" /> Add the ATS skeleton
          </button>
        </div>
      )}

      {resume.sections.map((section, index) => (
        <SectionCard key={section.id} section={section} index={index} total={resume.sections.length} />
      ))}

      <div className="relative">
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="rf-btn w-full justify-start border-dashed text-ink-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Add a section
          <ChevronDown className={cx('ml-auto h-3.5 w-3.5 transition-transform', adding && 'rotate-180')} />
        </button>
        {adding && (
          <div className="absolute inset-x-0 top-full z-20 mt-1 grid grid-cols-2 gap-1 rounded-xl border border-ink-700 bg-ink-850 p-1.5 shadow-panel">
            {ADDABLE.map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  addSection(kind)
                  setAdding(false)
                }}
                className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink-300 transition hover:bg-ink-800 hover:text-white"
              >
                {SECTION_KIND_LABEL[kind]}
                {present.has(kind) && kind !== 'custom' && <span className="text-[10px] text-ink-500">add anyway</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="px-1 pb-6 pt-1 text-[11px] leading-relaxed text-ink-500">
        Everything is saved in this browser as you type. Export a JSON backup from the toolbar before switching machines.
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function ProfileCard() {
  const resume = useStore((s) => s.active())
  const patch = useStore((s) => s.patchProfile)
  const addExtra = useStore((s) => s.addExtra)
  const patchExtra = useStore((s) => s.patchExtra)
  const removeExtra = useStore((s) => s.removeExtra)
  const p = resume.profile

  return (
    <Panel
      title="Contact & header"
      subtitle={p.fullName || 'Your name here'}
      right={
        <button type="button" className="rf-icon-btn" onClick={addExtra} title="Add custom contact line">
          <Plus className="h-3.5 w-3.5" />
        </button>
      }
    >
      <div className="space-y-2.5">
        <Field label="Full name">
          <TextInput value={p.fullName} onChange={(v) => patch({ fullName: v })} placeholder="Nur Aisyah Rahman" />
        </Field>
        <Field label="Headline" hint="Optional. A one-line positioning statement, e.g. “Senior Frontend Engineer · React & TypeScript”.">
          <TextInput value={p.headline} onChange={(v) => patch({ headline: v })} placeholder="Senior Frontend Engineer" />
        </Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Email">
            <TextInput value={p.email} onChange={(v) => patch({ email: v })} inputMode="email" placeholder="you@example.com" />
          </Field>
          <Field label="Phone">
            <TextInput value={p.phone} onChange={(v) => patch({ phone: v })} inputMode="tel" placeholder="+60 12 345 6789" />
          </Field>
        </div>
        <Field label="Location">
          <TextInput value={p.location} onChange={(v) => patch({ location: v })} placeholder="Kuala Lumpur, Malaysia" />
        </Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Website">
            <TextInput value={p.website} onChange={(v) => patch({ website: v })} placeholder="yoursite.dev" />
          </Field>
          <Field label="LinkedIn">
            <TextInput value={p.linkedin} onChange={(v) => patch({ linkedin: v })} placeholder="linkedin.com/in/you" />
          </Field>
        </div>
        <Field label="GitHub / Portfolio">
          <TextInput value={p.github} onChange={(v) => patch({ github: v })} placeholder="github.com/you" />
        </Field>
        {p.extras.length > 0 && (
          <div className="space-y-2 rounded-lg border border-ink-800 bg-ink-950/40 p-2">
            {p.extras.map((extra) => (
              <div key={extra.id} className="flex items-center gap-1.5">
                <input
                  className="rf-input w-28 flex-none px-2 py-1 text-[11.5px]"
                  value={extra.label}
                  onChange={(e) => patchExtra(extra.id, { label: e.target.value })}
                  placeholder="Label"
                />
                <input
                  className="rf-input flex-1 px-2 py-1 text-[11.5px]"
                  value={extra.value}
                  onChange={(e) => patchExtra(extra.id, { value: e.target.value })}
                  placeholder="Value"
                />
                <button type="button" className="rf-icon-btn" onClick={() => removeExtra(extra.id)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  )
}

/* ------------------------------------------------------------------ */

function SectionCard({ section, index, total }: { section: Section; index: number; total: number }) {
  const store = useStore()
  const collapsed = store.ui.collapsed[section.id]
  const toggle = store.toggleCollapsed
  const patchSection = store.patchSection
  const moveSection = store.moveSection
  const deleteSection = store.deleteSection
  const addEntry = store.addEntry

  const isSkills = section.kind === 'skills' || section.kind === 'languages'
  const isSummary = section.kind === 'summary'
  const core = coreFor(section.kind)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // A core section with nothing in it yet: show what ATS expects instead of a blank box.
  const empty =
    section.kind === 'summary'
      ? !section.entries.some((e) => e.bullets.some((b) => b.trim()))
      : !section.entries.some(
          (e) =>
            e.title.trim() ||
            e.organization.trim() ||
            e.location.trim() ||
            e.tags.length > 0 ||
            e.bullets.some((b) => b.trim()),
        )

  return (
    <div id={`sec-${section.id}`} className={cx('rf-card overflow-hidden transition', !section.visible && 'opacity-60')}>
      <div className="flex items-center gap-1 px-2 py-1.5">
        <button
          type="button"
          onClick={() => toggle(section.id)}
          className="rf-icon-btn -ml-0.5"
          aria-label={collapsed ? 'Expand' : 'Collapse'}
        >
          <ChevronDown className={cx('h-3.5 w-3.5 transition-transform', collapsed && '-rotate-90')} />
        </button>
        <input
          value={section.title}
          onChange={(e) => patchSection(section.id, { title: e.target.value })}
          title={section.title}
          className="min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[12.5px] font-semibold text-ink-300 outline-none transition hover:border-ink-800 focus:border-blue-500/60 focus:bg-ink-900"
        />
        {core && (
          <span
            className="flex-none rounded border border-ink-700 px-1 py-px text-[9px] uppercase tracking-wide text-ink-500"
            title="One of the four sections ATS needs"
          >
            ATS
          </span>
        )}
        <button type="button" className="rf-icon-btn" onClick={() => moveSection(section.id, -1)} disabled={index === 0} title="Move up">
          <ArrowUp className={cx('h-3.5 w-3.5', index === 0 && 'opacity-30')} />
        </button>
        <button type="button" className="rf-icon-btn" onClick={() => moveSection(section.id, 1)} disabled={index === total - 1} title="Move down">
          <ArrowDown className={cx('h-3.5 w-3.5', index === total - 1 && 'opacity-30')} />
        </button>
        <button
          type="button"
          className="rf-icon-btn"
          onClick={() => patchSection(section.id, { visible: !section.visible })}
          title={section.visible ? 'Hide from all exports' : 'Show in exports'}
        >
          {section.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          className="rf-icon-btn hover:!text-rose-300"
          onClick={() => (isCore(section.kind) ? setConfirmDelete(true) : deleteSection(section.id))}
          title={isCore(section.kind) ? 'Remove a required section' : 'Delete section'}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {confirmDelete && (
        <div className="mx-2.5 mb-2 rounded-lg border border-rose-900/60 bg-rose-950/25 px-2.5 py-2">
          <p className="text-[11.5px] font-medium text-rose-200">
            {section.title} is one of the four sections ATS needs.
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-rose-200/70">
            Hiding keeps it out of the PDF but leaves it here so you can fill it in later.
          </p>
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              className="rf-btn px-2 py-0.5 text-[10.5px]"
              onClick={() => {
                patchSection(section.id, { visible: false })
                setConfirmDelete(false)
              }}
            >
              Hide instead
            </button>
            <button
              type="button"
              className="rf-btn border-rose-900/60 px-2 py-0.5 text-[10.5px] text-rose-300 hover:bg-rose-950/40"
              onClick={() => deleteSection(section.id)}
            >
              Delete anyway
            </button>
            <button
              type="button"
              className="rf-btn ml-auto px-2 py-0.5 text-[10.5px] text-ink-400"
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!collapsed && (
        <div className="border-t border-ink-800/80 p-2.5">
          {core && empty && (
            <div className="mb-2 rounded-lg border border-blue-900/40 bg-blue-950/15 px-2.5 py-2">
              <p className="text-[11px] font-medium text-blue-200">What ATS needs here</p>
              <ul className="mt-1 space-y-0.5">
                {core.needs.map((need) => (
                  <li key={need} className="flex gap-1.5 text-[11px] leading-snug text-ink-400">
                    <span className="text-blue-500/70">·</span>
                    <span>{need}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {isSummary ? (
            <SummaryEditor section={section} />
          ) : isSkills ? (
            <SkillsEditor section={section} />
          ) : (
            <div className="space-y-2">
              {section.entries.map((entry) => (
                <EntryEditor key={entry.id} entry={entry} section={section} />
              ))}
              <button type="button" onClick={() => addEntry(section.id)} className="rf-btn w-full border-dashed text-ink-400">
                <Plus className="h-3.5 w-3.5" />
                Add {section.kind === 'education' ? 'education' : section.kind === 'projects' ? 'project' : 'entry'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function SummaryEditor({ section }: { section: Section }) {
  const patchEntry = useStore((s) => s.patchEntry)
  const writeSummary = useStore((s) => s.writeSummary)
  const [writing, setWriting] = useState(false)
  const entry = section.entries[0]
  const text = entry?.bullets.join('\n\n') ?? ''
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return (
    <div>
      {writing ? (
        <div className="mb-2">
          <SummaryWriter
            sectionId={section.id}
            current={text}
            onClose={() => setWriting(false)}
            onRestore={(previous) => writeSummary(section.id, previous)}
          />
        </div>
      ) : (
        <div className="mb-1.5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setWriting(true)}
            className="rf-btn border-blue-800/60 bg-blue-950/30 px-2 py-1 text-[11px] text-blue-200 hover:border-blue-700/70 hover:bg-blue-900/30"
          >
            <Sparkles className="h-3 w-3" />
            {text.trim() ? 'Rewrite summary' : 'Write it for me'}
          </button>
          {!text.trim() && (
            <span className="text-[10.5px] text-ink-600">from your skills + results</span>
          )}
        </div>
      )}
      <TextArea
        value={text}
        minHeight={110}
        placeholder="Frontend engineer with 6 years building…"
        onChange={(v) => {
          if (entry) patchEntry(section.id, entry.id, { bullets: [v] })
        }}
      />
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-500">
        <span>{words} words · aim for 40–70</span>
        <span className={cx(words > 90 && 'text-amber-400')}>{text.length} chars</span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function SkillsEditor({ section }: { section: Section }) {
  const { patchEntry, addEntry, deleteEntry, addTag, removeTag } = useStore()
  return (
    <div className="space-y-2">
      {section.entries.map((entry) => (
        <div key={entry.id} className="rounded-lg border border-ink-800 bg-ink-950/40 p-2">
          <div className="flex items-center gap-1.5">
            <input
              value={entry.title}
              onChange={(e) => patchEntry(section.id, entry.id, { title: e.target.value })}
              placeholder="Group name (e.g. Languages)"
              className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[11.5px] font-medium text-ink-300 outline-none hover:border-ink-800 focus:border-blue-500/60"
            />
            <button type="button" className="rf-icon-btn" onClick={() => deleteEntry(section.id, entry.id)} title="Remove group">
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          <TagInput
            tags={entry.tags}
            onAdd={(tag) => addTag(section.id, entry.id, tag)}
            onRemove={(tag) => removeTag(section.id, entry.id, tag)}
          />
        </div>
      ))}
      <button type="button" onClick={() => addEntry(section.id)} className="rf-btn w-full border-dashed text-ink-400">
        <Plus className="h-3.5 w-3.5" />
        Add skill group
      </button>
    </div>
  )
}

function TagInput({ tags, onAdd, onRemove }: { tags: string[]; onAdd: (t: string) => void; onRemove: (t: string) => void }) {
  const [draft, setDraft] = useState('')
  const commit = () => {
    const parts = draft.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)
    parts.forEach(onAdd)
    setDraft('')
  }
  return (
    <div className="mt-1.5 rounded-md border border-ink-800 bg-ink-900/60 p-1.5">
      <div className="flex flex-wrap gap-1">
        {tags.map((tag) => (
          <span
            key={tag}
            className="group inline-flex items-center gap-1 rounded-md border border-ink-700 bg-ink-800 px-1.5 py-0.5 text-[11px] text-ink-300"
          >
            {tag}
            <button type="button" onClick={() => onRemove(tag)} className="text-ink-500 transition hover:text-rose-300">
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              commit()
            } else if (e.key === 'Backspace' && !draft && tags.length) {
              onRemove(tags[tags.length - 1])
            }
          }}
          onBlur={commit}
          placeholder={tags.length ? 'Add…' : 'Type a skill, press Enter'}
          className="min-w-[80px] flex-1 bg-transparent px-1 py-0.5 text-[11.5px] text-ink-300 outline-none placeholder:text-ink-600"
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

const LABELS: Record<string, { title: string; org: string; meta: string; link: string }> = {
  experience: { title: 'Job title', org: 'Company', meta: 'Detail (optional)', link: 'Link (optional)' },
  education: { title: 'Degree', org: 'Institution', meta: 'Honours / GPA', link: 'Link (optional)' },
  projects: { title: 'Project name', org: 'Link or context', meta: 'Tech / role', link: '' },
  certifications: { title: 'Certification', org: 'Issuer', meta: 'Credential ID', link: 'Verify URL' },
  awards: { title: 'Award', org: 'Granting body', meta: 'Detail', link: 'Link (optional)' },
  publications: { title: 'Title', org: 'Venue / journal', meta: 'Authors & year', link: 'DOI or URL' },
  custom: { title: 'Title', org: 'Organisation', meta: 'Detail', link: 'Link (optional)' },
}

function EntryEditor({ entry, section }: { entry: Entry; section: Section }) {
  const { patchEntry, deleteEntry, duplicateEntry, moveEntry, addBullet, patchBullet, deleteBullet, moveBullet } =
    useStore()
  const labels = LABELS[section.kind] ?? LABELS.custom
  const [open, setOpen] = useState(!entry.title && !entry.organization)
  const [ideasTab, setIdeasTab] = useState<BulletTab | null>(null)
  const hasBullets = !['certifications', 'awards', 'education'].includes(section.kind)

  return (
    <div className="rounded-lg border border-ink-800 bg-ink-950/40">
      <div className="flex items-center gap-1 px-2 py-1">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          <ChevronDown className={cx('h-3 w-3 flex-none text-ink-600 transition-transform', !open && '-rotate-90')} />
          <span className="truncate text-[11.5px] font-medium text-ink-400">
            {entry.title || entry.organization || 'Untitled entry'}
          </span>
          {entry.startDate && (
            <span className="ml-auto flex-none text-[10.5px] text-ink-600">
              {entry.startDate.slice(0, 7)}
              {entry.current ? ' – now' : entry.endDate ? ` – ${entry.endDate.slice(0, 7)}` : ''}
            </span>
          )}
        </button>
        <button type="button" className="rf-icon-btn" onClick={() => moveEntry(section.id, entry.id, -1)} title="Move up">
          <ArrowUp className="h-3 w-3" />
        </button>
        <button type="button" className="rf-icon-btn" onClick={() => moveEntry(section.id, entry.id, 1)} title="Move down">
          <ArrowDown className="h-3 w-3" />
        </button>
        <button type="button" className="rf-icon-btn" onClick={() => duplicateEntry(section.id, entry.id)} title="Duplicate">
          <Copy className="h-3 w-3" />
        </button>
        <button type="button" className="rf-icon-btn hover:!text-rose-300" onClick={() => deleteEntry(section.id, entry.id)} title="Delete">
          <Trash2 className="h-3 w-3" />
        </button>
      </div>

      {open && (
        <div className="space-y-2 px-2 pb-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            <input
              className="rf-input px-2 py-1.5 text-[12px]"
              value={entry.title}
              onChange={(e) => patchEntry(section.id, entry.id, { title: e.target.value })}
              placeholder={labels.title}
            />
            <input
              className="rf-input px-2 py-1.5 text-[12px]"
              value={entry.organization}
              onChange={(e) => patchEntry(section.id, entry.id, { organization: e.target.value })}
              placeholder={labels.org}
            />
          </div>
          {section.kind !== 'projects' && (
            <div className="grid grid-cols-2 gap-1.5">
              <input
                className="rf-input px-2 py-1.5 text-[12px]"
                value={entry.location}
                onChange={(e) => patchEntry(section.id, entry.id, { location: e.target.value })}
                placeholder="Location"
              />
              <input
                className="rf-input px-2 py-1.5 text-[12px]"
                value={entry.meta}
                onChange={(e) => patchEntry(section.id, entry.id, { meta: e.target.value })}
                placeholder={labels.meta}
              />
            </div>
          )}
          {section.kind === 'projects' && (
            <input
              className="rf-input px-2 py-1.5 text-[12px]"
              value={entry.meta}
              onChange={(e) => patchEntry(section.id, entry.id, { meta: e.target.value })}
              placeholder={labels.meta}
            />
          )}

          <div className="flex items-center gap-1.5">
            <DateField
              value={entry.startDate}
              onChange={(v) => patchEntry(section.id, entry.id, { startDate: v })}
              placeholder="Start 2021-03"
            />
            <span className="text-[11px] text-ink-600">→</span>
            <DateField
              value={entry.current ? '' : entry.endDate}
              disabled={entry.current}
              onChange={(v) => patchEntry(section.id, entry.id, { endDate: v })}
              placeholder="End 2024-08"
            />
            <button
              type="button"
              onClick={() => patchEntry(section.id, entry.id, { current: !entry.current })}
              className={cx(
                'flex-none rounded-md border px-2 py-1.5 text-[11px] font-medium transition',
                entry.current
                  ? 'border-emerald-800/60 bg-emerald-950/40 text-emerald-300'
                  : 'border-ink-700 bg-ink-850 text-ink-500 hover:text-ink-300',
              )}
              title="Currently in this role"
            >
              Present
            </button>
          </div>

          {hasBullets && (
            <div className="space-y-1.5">
              {entry.bullets.map((bullet, i) => (
                <BulletRow
                  key={i}
                  value={bullet}
                  index={i}
                  total={entry.bullets.length}
                  onChange={(v) => patchBullet(section.id, entry.id, i, v)}
                  onRemove={() => deleteBullet(section.id, entry.id, i)}
                  onMove={(d) => moveBullet(section.id, entry.id, i, d)}
                />
              ))}
              <button
                type="button"
                onClick={() => addBullet(section.id, entry.id)}
                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] text-ink-500 transition hover:bg-ink-900 hover:text-ink-300"
              >
                <Plus className="h-3 w-3" /> Add bullet
              </button>

              {ideasTab && (
                <BulletIdeas
                  key={ideasTab}
                  initialTab={ideasTab}
                  sectionId={section.id}
                  entry={entry}
                  onClose={() => setIdeasTab(null)}
                />
              )}

              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setIdeasTab((v) => (v === 'ideas' ? null : 'ideas'))}
                  aria-expanded={ideasTab === 'ideas'}
                  className={cx(
                    'flex flex-1 items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11.5px] transition',
                    ideasTab === 'ideas'
                      ? 'bg-blue-950/40 text-blue-200'
                      : 'text-blue-300/70 hover:bg-blue-950/30 hover:text-blue-200',
                  )}
                >
                  <Lightbulb className="h-3 w-3 flex-none" />
                  {ideasTab === 'ideas' ? 'Hide ideas' : 'No idea what to write?'}
                  {ideasTab !== 'ideas' && entry.bullets.filter((b) => b.trim()).length < 3 && (
                    <span className="ml-auto flex-none text-[10px] text-ink-600">aim for 4–6</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIdeasTab((v) => (v === 'rephrase' ? null : 'rephrase'))}
                  aria-expanded={ideasTab === 'rephrase'}
                  title="Describe the work in plain English and let a model on this machine write the bullets"
                  className={cx(
                    'flex flex-1 items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11.5px] transition',
                    ideasTab === 'rephrase'
                      ? 'bg-emerald-950/40 text-emerald-200'
                      : 'text-emerald-300/70 hover:bg-emerald-950/30 hover:text-emerald-200',
                  )}
                >
                  <Sparkles className="h-3 w-3 flex-none" />
                  {ideasTab === 'rephrase' ? 'Hide AI drafts' : 'Draft with AI'}
                </button>
              </div>
              <PasteBullets onPaste={(text) => {
                splitBullets(text).forEach((b) => {
                  const idx = useStore.getState().active().sections
                    .find((s) => s.id === section.id)?.entries.find((e) => e.id === entry.id)?.bullets.length ?? 0
                  useStore.getState().addBullet(section.id, entry.id)
                  useStore.getState().patchBullet(section.id, entry.id, idx, b)
                })
              }} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function DateField({
  value, onChange, placeholder, disabled,
}: { value: string; onChange: (v: string) => void; placeholder: string; disabled?: boolean }) {
  return (
    <input
      className={cx('rf-input px-2 py-1.5 text-[11.5px] tabular-nums', disabled && 'opacity-40')}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => onChange(normaliseDateInput(e.target.value))}
      spellCheck={false}
    />
  )
}

function BulletRow({
  value, index, total, onChange, onRemove, onMove,
}: {
  value: string
  index: number
  total: number
  onChange: (v: string) => void
  onRemove: () => void
  onMove: (delta: number) => void
}) {
  const signals = useMemo(() => analyseBullet(value), [value])
  const rewrite = useMemo(() => suggestRewrite(value), [value])
  const flagged = signals.filter((s) => s.tone === 'warn' || s.tone === 'bad')
  const areaRef = useRef<HTMLTextAreaElement>(null)

  // Existing and inserted bullets arrive with text already in them, so the box has
  // to measure itself without waiting for a keystroke.
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])

  return (
    <div className="group rounded-md border border-ink-800 bg-ink-900/70 p-1.5 transition focus-within:border-blue-500/40">
      <div className="flex gap-1.5">
        <span className="mt-1 select-none text-[11px] text-ink-600">•</span>
        <textarea
          ref={areaRef}
          value={value}
          rows={1}
          spellCheck
          onChange={(e) => {
            onChange(e.target.value)
            const el = e.currentTarget
            el.style.height = 'auto'
            el.style.height = `${el.scrollHeight + 2}px`
          }}
          placeholder="Led … cutting … by 40%"
          className="min-h-[26px] flex-1 resize-none overflow-hidden bg-transparent text-[12px] leading-relaxed text-ink-300 outline-none placeholder:text-ink-600"
        />
        <div className="flex flex-none flex-col gap-0.5 opacity-0 transition group-hover:opacity-100">
          <button type="button" onClick={() => onMove(-1)} disabled={index === 0} className="rf-icon-btn h-5 w-5" title="Move up">
            <ArrowUp className="h-2.5 w-2.5" />
          </button>
          <button type="button" onClick={() => onMove(1)} disabled={index === total - 1} className="rf-icon-btn h-5 w-5" title="Move down">
            <ArrowDown className="h-2.5 w-2.5" />
          </button>
          <button type="button" onClick={onRemove} className="rf-icon-btn h-5 w-5 hover:!text-rose-300" title="Delete bullet">
            <X className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>

      {(flagged.length > 0 || rewrite) && (
        <div className="mt-1 flex flex-wrap items-center gap-1 pl-3.5">
          {flagged.slice(0, 3).map((s) => (
            <span
              key={s.id}
              title={s.tip}
              className={cx(
                'cursor-help rounded border px-1 py-px text-[10px] font-medium',
                s.tone === 'bad'
                  ? 'border-rose-900/60 bg-rose-950/40 text-rose-300'
                  : 'border-amber-900/50 bg-amber-950/30 text-amber-300/90',
              )}
            >
              {s.label}
            </span>
          ))}
          {rewrite && (
            <button
              type="button"
              onClick={() => onChange(rewrite)}
              className="inline-flex items-center gap-1 rounded border border-blue-900/60 bg-blue-950/40 px-1 py-px text-[10px] font-medium text-blue-300 transition hover:bg-blue-950/70"
              title={`Rewrite as: ${rewrite}`}
            >
              <Wand2 className="h-2.5 w-2.5" /> Fix
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function PasteBullets({ onPaste }: { onPaste: (text: string) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] text-ink-600 transition hover:bg-ink-900 hover:text-ink-400"
      >
        <Sparkles className="h-3 w-3" /> Paste bullets from an old resume
      </button>
    )
  }

  return (
    <div className="rounded-md border border-ink-800 bg-ink-950/60 p-1.5">
      <textarea
        ref={ref}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder="Paste one bullet per line, or a paragraph with • separators…"
        className="rf-input min-h-[64px] resize-y text-[11.5px]"
      />
      <div className="mt-1 flex justify-end gap-1.5">
        <button type="button" className="rf-btn px-2 py-1 text-[11px]" onClick={() => { setOpen(false); setText('') }}>
          Cancel
        </button>
        <button
          type="button"
          className="rf-btn rf-btn-primary px-2 py-1 text-[11px]"
          onClick={() => {
            if (text.trim()) onPaste(text)
            setText('')
            setOpen(false)
          }}
        >
          Split into bullets
        </button>
      </div>
    </div>
  )
}

export { SECTION_PRESETS, Toggle }

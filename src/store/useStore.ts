import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Entry, Resume, Section, SectionKind, Theme, TemplateId } from '../types'
import {
  DEFAULT_THEME, SECTION_PRESETS, TEMPLATE_THEME, blankEntry, blankSection, sampleResume,
} from '../lib/defaults'
import { withCoreSections } from '../lib/structure'
import { uid } from '../lib/utils'

export type Panel = 'content' | 'design'
export type Pane = 'preview' | 'ats'

interface Ui {
  panel: Panel
  pane: Pane
  zoom: number | 'fit'
  collapsed: Record<string, boolean>
}

interface Store {
  resumes: Resume[]
  activeId: string
  lastSavedAt: number
  ui: Ui

  active: () => Resume
  setUi: (patch: Partial<Ui>) => void
  toggleCollapsed: (id: string) => void

  patchProfile: (patch: Partial<Resume['profile']>) => void
  addExtra: () => void
  patchExtra: (id: string, patch: Partial<{ label: string; value: string }>) => void
  removeExtra: (id: string) => void

  addSection: (kind: SectionKind) => void
  /** Puts back any of the four ATS-required sections that are missing. */
  restoreCore: (kind?: SectionKind) => void
  patchSection: (id: string, patch: Partial<Omit<Section, 'id' | 'entries'>>) => void
  deleteSection: (id: string) => void
  moveSection: (id: string, delta: number) => void

  addEntry: (sectionId: string) => void
  patchEntry: (sectionId: string, entryId: string, patch: Partial<Entry>) => void
  /** Replaces the summary, creating its entry if the section is still empty. */
  writeSummary: (sectionId: string, text: string) => void
  deleteEntry: (sectionId: string, entryId: string) => void
  duplicateEntry: (sectionId: string, entryId: string) => void
  moveEntry: (sectionId: string, entryId: string, delta: number) => void

  addBullet: (sectionId: string, entryId: string) => void
  patchBullet: (sectionId: string, entryId: string, index: number, text: string) => void
  deleteBullet: (sectionId: string, entryId: string, index: number) => void
  moveBullet: (sectionId: string, entryId: string, index: number, delta: number) => void

  addTag: (sectionId: string, entryId: string, tag: string) => void
  removeTag: (sectionId: string, entryId: string, tag: string) => void
  /** Used by the ATS panel: append keywords straight into the skills section. */
  addSkills: (skills: string[]) => void

  patchTheme: (patch: Partial<Theme>) => void
  applyTemplate: (id: TemplateId) => void
  resetTheme: () => void
  patchTarget: (patch: Partial<Resume['target']>) => void
  /** 'MY' scores to Malaysian conventions; 'GLOBAL' to the international baseline. */
  setRegion: (region: 'MY' | 'GLOBAL') => void

  newResume: () => void
  duplicateResume: (id: string) => void
  deleteResume: (id: string) => void
  renameResume: (id: string, label: string) => void
  selectResume: (id: string) => void
  importResume: (resume: Resume) => void
}

const initial = sampleResume()

const touch = (r: Resume): Resume => ({ ...r, updatedAt: Date.now() })

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const mutate = (fn: (r: Resume) => Resume) =>
        set((state) => ({
          lastSavedAt: Date.now(),
          resumes: state.resumes.map((r) => (r.id === state.activeId ? touch(fn(r)) : r)),
        }))

      const mapSection = (
        sectionId: string,
        fn: (section: Section) => Section,
      ) => mutate((r) => ({
        ...r,
        sections: r.sections.map((s) => (s.id === sectionId ? fn(s) : s)),
      }))

      const mapEntry = (
        sectionId: string,
        entryId: string,
        fn: (entry: Entry) => Entry,
      ) => mapSection(sectionId, (s) => ({
        ...s,
        entries: s.entries.map((e) => (e.id === entryId ? fn(e) : e)),
      }))

      const move = <T,>(arr: T[], from: number, delta: number): T[] => {
        const to = from + delta
        if (to < 0 || to >= arr.length) return arr
        const next = arr.slice()
        const [item] = next.splice(from, 1)
        next.splice(to, 0, item)
        return next
      }

      return {
        resumes: [initial],
        activeId: initial.id,
        lastSavedAt: Date.now(),
        ui: { panel: 'content', pane: 'preview', zoom: 'fit', collapsed: {} },

        active: () => {
          const state = get()
          return state.resumes.find((r) => r.id === state.activeId) ?? state.resumes[0]
        },
        setUi: (patch) => set((s) => ({ ui: { ...s.ui, ...patch } })),
        toggleCollapsed: (id) =>
          set((s) => ({ ui: { ...s.ui, collapsed: { ...s.ui.collapsed, [id]: !s.ui.collapsed[id] } } })),

        patchProfile: (patch) => mutate((r) => ({ ...r, profile: { ...r.profile, ...patch } })),
        addExtra: () =>
          mutate((r) => ({
            ...r,
            profile: { ...r.profile, extras: [...r.profile.extras, { id: uid('x'), label: 'Label', value: '' }] },
          })),
        patchExtra: (id, patch) =>
          mutate((r) => ({
            ...r,
            profile: {
              ...r.profile,
              extras: r.profile.extras.map((x) => (x.id === id ? { ...x, ...patch } : x)),
            },
          })),
        removeExtra: (id) =>
          mutate((r) => ({
            ...r,
            profile: { ...r.profile, extras: r.profile.extras.filter((x) => x.id !== id) },
          })),

        addSection: (kind) =>
          mutate((r) => ({ ...r, sections: [...r.sections, blankSection(kind)] })),
        restoreCore: (kind) => mutate((r) => ({ ...r, sections: withCoreSections(r.sections, kind, true) })),
        patchSection: (id, patch) => mapSection(id, (s) => ({ ...s, ...patch })),
        deleteSection: (id) => mutate((r) => ({ ...r, sections: r.sections.filter((s) => s.id !== id) })),
        moveSection: (id, delta) =>
          mutate((r) => {
            const index = r.sections.findIndex((s) => s.id === id)
            return { ...r, sections: move(r.sections, index, delta) }
          }),

        addEntry: (sectionId) =>
          mapSection(sectionId, (s) => ({ ...s, entries: [...s.entries, blankEntry(s.kind)] })),
        patchEntry: (sectionId, entryId, patch) => mapEntry(sectionId, entryId, (e) => ({ ...e, ...patch })),

        writeSummary: (sectionId, text) =>
          mapSection(sectionId, (s) => {
            const clean = text.trim()
            if (!clean) return s
            if (!s.entries.length) return { ...s, entries: [{ ...blankEntry('summary'), bullets: [clean] }] }
            const entries = s.entries.slice()
            entries[0] = { ...entries[0], bullets: [clean] }
            return { ...s, entries }
          }),
        deleteEntry: (sectionId, entryId) =>
          mapSection(sectionId, (s) => ({ ...s, entries: s.entries.filter((e) => e.id !== entryId) })),
        duplicateEntry: (sectionId, entryId) =>
          mapSection(sectionId, (s) => {
            const index = s.entries.findIndex((e) => e.id === entryId)
            if (index < 0) return s
            const source = s.entries[index]
            const clone: Entry = {
              ...source,
              id: uid('e'),
              bullets: [...source.bullets],
              tags: [...source.tags],
            }
            const entries = s.entries.slice()
            entries.splice(index + 1, 0, clone)
            return { ...s, entries }
          }),
        moveEntry: (sectionId, entryId, delta) =>
          mapSection(sectionId, (s) => {
            const index = s.entries.findIndex((e) => e.id === entryId)
            return { ...s, entries: move(s.entries, index, delta) }
          }),

        addBullet: (sectionId, entryId) =>
          mapEntry(sectionId, entryId, (e) => ({ ...e, bullets: [...e.bullets, ''] })),
        patchBullet: (sectionId, entryId, index, text) =>
          mapEntry(sectionId, entryId, (e) => ({
            ...e,
            bullets: e.bullets.map((b, i) => (i === index ? text : b)),
          })),
        deleteBullet: (sectionId, entryId, index) =>
          mapEntry(sectionId, entryId, (e) => ({ ...e, bullets: e.bullets.filter((_, i) => i !== index) })),
        moveBullet: (sectionId, entryId, index, delta) =>
          mapEntry(sectionId, entryId, (e) => ({ ...e, bullets: move(e.bullets, index, delta) })),

        addTag: (sectionId, entryId, tag) => {
          const clean = tag.trim()
          if (!clean) return
          mapEntry(sectionId, entryId, (e) =>
            e.tags.some((t) => t.toLowerCase() === clean.toLowerCase())
              ? e
              : { ...e, tags: [...e.tags, clean] },
          )
        },
        removeTag: (sectionId, entryId, tag) =>
          mapEntry(sectionId, entryId, (e) => ({ ...e, tags: e.tags.filter((t) => t !== tag) })),

        addSkills: (skills) => {
          const clean = skills.map((s) => s.trim()).filter(Boolean)
          if (!clean.length) return
          mutate((r) => {
            const sections = r.sections.slice()
            let index = sections.findIndex((s) => s.kind === 'skills')
            if (index < 0) {
              sections.push(blankSection('skills'))
              index = sections.length - 1
            }
            const section = {
              ...sections[index],
              entries: sections[index].entries.map((e) => ({ ...e, tags: [...e.tags] })),
            }
            // Keep tailored keywords in their own group so they never pollute
            // an existing category like "Languages".
            let group = section.entries.find((e) => e.title.trim().toLowerCase() === 'additional skills')
            if (!group) {
              group = { ...blankEntry('skills'), title: 'Additional Skills', tags: [] }
              section.entries = [...section.entries, group]
            }
            for (const skill of clean) {
              if (!group.tags.some((t) => t.toLowerCase() === skill.toLowerCase())) group.tags.push(skill)
            }
            sections[index] = section
            return { ...r, sections }
          })
        },

        patchTheme: (patch) => mutate((r) => ({ ...r, theme: { ...r.theme, ...patch } })),
        applyTemplate: (id) =>
          mutate((r) => ({ ...r, theme: { ...DEFAULT_THEME, ...TEMPLATE_THEME[id], template: id } })),
        resetTheme: () => mutate((r) => ({ ...r, theme: { ...DEFAULT_THEME } })),
        patchTarget: (patch) => mutate((r) => ({ ...r, target: { ...r.target, ...patch } })),
        setRegion: (region) => mutate((r) => ({ ...r, region })),

        newResume: () => {
          const resume: Resume = {
            id: uid('r'),
            label: 'Untitled resume',
            updatedAt: Date.now(),
            profile: {
              fullName: '', headline: '', email: '', phone: '', location: '',
              website: '', linkedin: '', github: '', extras: [],
            },
            sections: (['summary', 'experience', 'education', 'skills'] as SectionKind[]).map((kind) => {
              const section = blankSection(kind)
              if (kind === 'skills') section.entries = [{ ...blankEntry('skills'), title: 'Core Skills', tags: [] }]
              if (kind === 'summary') section.entries = [{ ...blankEntry('summary'), bullets: [''] }]
              return section
            }),
            theme: { ...DEFAULT_THEME },
            target: { role: '', level: '', company: '', jobDescription: '' },
          }
          set((s) => ({ resumes: [...s.resumes, resume], activeId: resume.id, lastSavedAt: Date.now() }))
        },
        duplicateResume: (id) =>
          set((s) => {
            const source = s.resumes.find((r) => r.id === id)
            if (!source) return s
            const clone: Resume = {
              ...structuredClone(source),
              id: uid('r'),
              label: `${source.label} (copy)`,
              updatedAt: Date.now(),
            }
            return { resumes: [...s.resumes, clone], activeId: clone.id, lastSavedAt: Date.now() }
          }),
        deleteResume: (id) =>
          set((s) => {
            if (s.resumes.length <= 1) return s
            const resumes = s.resumes.filter((r) => r.id !== id)
            return {
              resumes,
              activeId: s.activeId === id ? resumes[0].id : s.activeId,
              lastSavedAt: Date.now(),
            }
          }),
        renameResume: (id, label) =>
          set((s) => ({
            resumes: s.resumes.map((r) => (r.id === id ? { ...r, label } : r)),
            lastSavedAt: Date.now(),
          })),
        selectResume: (id) => set({ activeId: id }),
        importResume: (resume) =>
          set((s) => {
            const clone: Resume = { ...resume, id: uid('r'), updatedAt: Date.now() }
            return {
              resumes: [...s.resumes, clone],
              activeId: clone.id,
              lastSavedAt: Date.now(),
            }
          }),
      }
    },
    {
      name: 'resume-forge-v1',
      version: 1,
      partialize: (state) => ({ resumes: state.resumes, activeId: state.activeId, ui: state.ui }),
      migrate: (persisted) => persisted as never,
      onRehydrateStorage: () => (state) => {
        // Guard against a corrupted or emptied store.
        if (state && (!state.resumes || state.resumes.length === 0)) {
          state.resumes = [sampleResume()]
          state.activeId = state.resumes[0].id
        }
      },
    },
  ),
)

export const SECTION_KIND_LABEL: Record<SectionKind, string> = {
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  awards: 'Awards',
  publications: 'Publications',
  languages: 'Languages',
  custom: 'Custom',
}

export const SECTION_HINT = (kind: SectionKind): string => SECTION_PRESETS[kind].hint

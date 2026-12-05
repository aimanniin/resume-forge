import type { CSSProperties, ReactNode } from 'react'
import type { Entry, Resume, Section, Theme } from '../types'
import { FONT_STACK } from '../lib/defaults'
import { dateRange } from '../lib/utils'

export const PAGE_MM = {
  A4: { w: 210, h: 297 },
  LETTER: { w: 215.9, h: 279.4 },
} as const

export function pageSize(theme: Theme) {
  return PAGE_MM[theme.pageSize] ?? PAGE_MM.A4
}

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const n = Number.parseInt(full, 16)
  if (Number.isNaN(n)) return `rgba(30,58,95,${alpha})`
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return `rgba(${r},${g},${b},${alpha})`
}

const BULLET_CHAR: Record<Theme['bullet'], string> = {
  disc: '•',
  dash: '–',
  square: '▪',
  none: '',
}

interface Props {
  resume: Resume
  mode?: 'screen' | 'print'
}

export function ResumeDocument({ resume, mode = 'screen' }: Props) {
  const t = resume.theme
  const page = pageSize(t)
  const print = mode === 'print'

  const docStyle: CSSProperties = {
    width: print ? '100%' : `${page.w}mm`,
    minHeight: print ? undefined : `${page.h}mm`,
    padding: print ? 0 : `${t.marginY}mm ${t.marginX}mm`,
    background: t.paperTint,
    color: t.textColor,
    fontFamily: FONT_STACK(t.font),
    fontSize: `${t.fontSize}pt`,
    lineHeight: t.lineHeight,
    fontKerning: 'normal',
    position: 'relative',
    overflowWrap: 'break-word',
  }

  return (
    <div className="rf-doc" style={docStyle}>
      <Header resume={resume} />
      {resume.sections
        .filter((s) => s.visible && (s.entries.length > 0 || s.kind === 'summary'))
        .map((section) => (
          <SectionBlock key={section.id} section={section} resume={resume} />
        ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Header({ resume }: { resume: Resume }) {
  const t = resume.theme
  const p = resume.profile
  const centered = t.headerAlign === 'center'
  const variant = t.template
  const sep = variant === 'classic' || variant === 'executive' || variant === 'academic' ? '  |  ' : '  ·  '

  const contacts = [p.email, p.phone, p.location, p.website, p.linkedin, p.github]
    .map((v) => v.trim())
    .filter(Boolean)

  return (
    <header
      style={{
        textAlign: centered ? 'center' : 'left',
        paddingBottom: variant === 'modern' ? 0 : `${Math.max(2, t.sectionGap * 0.25)}pt`,
        marginBottom: variant === 'compact' ? `${t.sectionGap * 0.6}pt` : `${t.sectionGap * 0.8}pt`,
      }}
    >
      {p.fullName.trim() && (
        <h1
          style={{
            margin: 0,
            fontSize: `${t.nameSize}pt`,
            lineHeight: 1.08,
            fontWeight: variant === 'executive' ? 600 : 700,
            letterSpacing: `${t.nameLetterSpacing}em`,
            textTransform: t.uppercaseName ? 'uppercase' : 'none',
            color: variant === 'modern' || variant === 'technical' ? t.textColor : t.textColor,
          }}
        >
          {p.fullName}
        </h1>
      )}

      {t.showHeadline && p.headline.trim() && (
        <div
          style={{
            marginTop: '3pt',
            fontSize: `${Math.max(9.5, t.fontSize * 0.98)}pt`,
            color: variant === 'modern' || variant === 'technical' ? t.accent : t.mutedColor,
            fontWeight: variant === 'modern' ? 500 : 400,
            letterSpacing: variant === 'executive' ? '0.06em' : 0,
          }}
        >
          {p.headline}
        </div>
      )}

      {variant === 'modern' && (
        <div
          style={{
            marginTop: '6pt',
            borderTop: `2px solid ${t.accent}`,
            width: centered ? '100%' : '100%',
            opacity: 0.95,
          }}
        />
      )}

      {contacts.length > 0 && (
        <div
          style={{
            marginTop: '5pt',
            fontSize: `${Math.max(8.8, t.fontSize * 0.92)}pt`,
            color: t.mutedColor,
            textAlign: centered ? 'center' : 'left',
            lineHeight: 1.45,
            letterSpacing: t.contactWrap ? '0.01em' : 0,
          }}
        >
          {contacts.join(sep)}
        </div>
      )}

      {p.extras.length > 0 && (
        <div
          style={{
            marginTop: '2pt',
            fontSize: `${Math.max(8.8, t.fontSize * 0.92)}pt`,
            color: t.mutedColor,
            textAlign: centered ? 'center' : 'left',
          }}
        >
          {p.extras
            .filter((e) => e.value.trim())
            .map((e) => `${e.label.trim()}: ${e.value.trim()}`)
            .join('   ·   ')}
        </div>
      )}
    </header>
  )
}

/* ------------------------------------------------------------------ */

function SectionBlock({ section, resume }: { section: Section; resume: Resume }) {
  const t = resume.theme

  return (
    <section style={{ marginTop: `${t.sectionGap}pt` }}>
      <SectionHeading title={section.title} theme={t} />
      <div style={{ marginTop: `${Math.max(2, t.sectionGap * 0.35)}pt` }}>
        {section.kind === 'summary' ? (
          (section.entries[0]?.bullets ?? [])
            .filter((b) => b.trim())
            .map((b, i) => (
              <p key={i} style={{ margin: 0, textAlign: 'left', hyphens: 'none' }}>
                {b}
              </p>
            ))
        ) : section.kind === 'skills' || section.kind === 'languages' ? (
          <SkillList section={section} />
        ) : (
          section.entries.map((entry, index) => (
            <EntryBlock
              key={entry.id}
              entry={entry}
              section={section}
              resume={resume}
              last={index === section.entries.length - 1}
            />
          ))
        )}
      </div>
    </section>
  )
}

function SectionHeading({ title, theme: t }: { title: string; theme: Theme }) {
  const color = t.accentHeadings ? t.accent : t.textColor
  // Keep tracking under ~0.08em: wider spacing makes PDF text extraction
  // insert spaces between glyphs ("P R O F E S S I O N A L"), which breaks
  // section detection in ATS parsers.
  const base: CSSProperties = {
    margin: 0,
    fontSize: `${t.headingSize}pt`,
    fontWeight: 700,
    letterSpacing: '0.05em',
    textTransform: t.headingCase === 'upper' ? 'uppercase' : t.headingCase === 'title' ? 'none' : 'none',
    color,
    lineHeight: 1.2,
  }

  if (t.headingStyle === 'smallcaps') {
    // No font-variant: small-caps here — Chrome positions each glyph
    // individually for it, which makes PDF text extract as "P R O F E S S I O N A L".
    return (
      <h2 style={{ ...base, fontWeight: 600, letterSpacing: '0.05em' }} className="rf-heading-anchor">
        {title}
      </h2>
    )
  }

  if (t.headingStyle === 'bar') {
    return (
      <h2
        className="rf-heading-anchor"
        style={{ ...base, borderLeft: `3pt solid ${t.accent}`, paddingLeft: '6pt' }}
      >
        {title}
      </h2>
    )
  }

  if (t.headingStyle === 'block') {
    return (
      <h2
        className="rf-heading-anchor"
        style={{
          ...base,
          background: rgba(t.accent, 0.1),
          padding: '2.5pt 6pt',
          borderLeft: `2.5pt solid ${t.accent}`,
        }}
      >
        {title}
      </h2>
    )
  }

  if (t.headingStyle === 'plain') {
    return (
      <h2 className="rf-heading-anchor" style={base}>
        {title}
      </h2>
    )
  }

  if (t.headingStyle === 'underline') {
    return (
      <h2 className="rf-heading-anchor" style={{ ...base, display: 'inline-block', paddingBottom: '1.5pt', borderBottom: `1.5pt solid ${t.accent}` }}>
        {title}
      </h2>
    )
  }

  // 'rule' — full-width hairline
  return (
    <h2
      className="rf-heading-anchor"
      style={{
        ...base,
        paddingBottom: '1.5pt',
        borderBottom: `0.75pt solid ${rgba(t.textColor, 0.55)}`,
      }}
    >
      {title}
    </h2>
  )
}

function SkillList({ section }: { section: Section }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5pt' }}>
      {section.entries.map((entry) => {
        const tags = entry.tags.map((x) => x.trim()).filter(Boolean)
        if (!tags.length) return null
        return (
          <div key={entry.id}>
            {entry.title.trim() && (
              <span style={{ fontWeight: 600 }}>
                {entry.title.trim()}
                <span style={{ fontWeight: 400, opacity: 0.55 }}>{': '}</span>
              </span>
            )}
            <span style={{ opacity: 0.95 }}>{tags.join(' · ')}</span>
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function EntryBlock({
  entry, section, resume, last,
}: {
  entry: Entry
  section: Section
  resume: Resume
  last: boolean
}) {
  const t = resume.theme
  const dates = dateRange(entry.startDate, entry.endDate, entry.current, t.dateFormat)
  const isEducation = section.kind === 'education'
  const isProject = section.kind === 'projects'
  const isCert = section.kind === 'certifications'
  const isPublication = section.kind === 'publications'
  const inlineHead = t.template === 'compact'

  // Projects put the org/link inline after the title, so it must not repeat below.
  const secondary = isProject
    ? entry.location.trim()
    : [entry.organization.trim(), entry.location.trim()].filter(Boolean).join(' — ')
  const bullets = entry.bullets.filter((b) => b.trim())
  const hasHead = Boolean(entry.title.trim() || entry.organization.trim())

  if (isCert) {
    return (
      <div className="rf-entry" style={{ marginBottom: last ? 0 : `${t.entryGap}pt`, display: 'flex', justifyContent: 'space-between', gap: '12pt' }}>
        <div>
          <span style={{ fontWeight: 600 }}>{entry.title}</span>
          {entry.organization && <span style={{ opacity: 0.85 }}>{` — ${entry.organization}`}</span>}
          {entry.meta && <span style={{ opacity: 0.7 }}>{` · ${entry.meta}`}</span>}
        </div>
        {dates && <span style={{ color: t.mutedColor, whiteSpace: 'nowrap', fontSize: '0.92em' }}>{dates}</span>}
      </div>
    )
  }

  return (
    <div className="rf-entry" style={{ marginBottom: last && !bullets.length ? 0 : `${t.entryGap}pt` }}>
      {hasHead && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '10pt',
            flexWrap: inlineHead ? 'wrap' : 'nowrap',
          }}
        >
          <div style={{ minWidth: 0 }}>
            {entry.title.trim() && (
              <span
                style={{
                  fontWeight: t.boldTitles || isProject || isPublication ? 700 : 600,
                  fontSize: `${t.fontSize * 1.02}pt`,
                  letterSpacing: isPublication ? 0 : '0.005em',
                }}
              >
                {entry.title}
              </span>
            )}
            {(inlineHead || (isProject && entry.organization)) && secondary && (
              <span style={{ color: t.mutedColor }}>
                {entry.title.trim() ? ' — ' : ''}
                {isProject ? <span style={{ fontStyle: t.italicMeta ? 'italic' : 'normal' }}>{secondary}</span> : secondary}
              </span>
            )}
          </div>
          {dates && (
            <span
              style={{
                color: t.mutedColor,
                whiteSpace: 'nowrap',
                fontSize: `${Math.max(8.5, t.fontSize * 0.9)}pt`,
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: '0.01em',
              }}
            >
              {dates}
            </span>
          )}
        </div>
      )}

      {!inlineHead && (secondary || entry.meta) && (
        <div style={{ marginTop: '0.5pt', color: t.mutedColor, fontSize: `${Math.max(8.8, t.fontSize * 0.94)}pt` }}>
          {secondary && (
            <span style={{ fontStyle: isEducation || t.italicMeta ? 'italic' : 'normal' }}>
              {secondary}
            </span>
          )}
          {entry.meta.trim() && (
            <span style={{ fontStyle: t.italicMeta ? 'italic' : 'normal' }}>
              {secondary ? ' · ' : ''}
              {entry.meta.trim()}
            </span>
          )}
        </div>
      )}

      {inlineHead && entry.meta.trim() && (
        <div style={{ color: t.mutedColor, fontSize: `${Math.max(8.5, t.fontSize * 0.92)}pt` }}>{entry.meta.trim()}</div>
      )}

      {entry.link.trim() && !isProject && (
        <div style={{ color: t.mutedColor, fontSize: `${Math.max(8.5, t.fontSize * 0.9)}pt` }}>{entry.link.trim()}</div>
      )}

      {bullets.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '1.5pt 0 0', padding: 0 }}>
          {bullets.map((bullet, i) => (
            <li
              key={i}
              style={{
                marginTop: i === 0 ? 0 : `${t.bulletGap}pt`,
                paddingLeft: '1em',
                textIndent: '-1em',
              }}
            >
              {t.bullet !== 'none' && (
                <span aria-hidden style={{ color: t.mutedColor }}>
                  {BULLET_CHAR[t.bullet]}{' '}
                </span>
              )}
              {bullet}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function DocumentFrame({ children }: { children: ReactNode }) {
  return <div className="rf-doc-outer">{children}</div>
}

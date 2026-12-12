import type { FontId, Resume, Section, SectionKind, TemplateId, Theme } from '../types'
import { uid } from './utils'

export const FONTS: { id: FontId; label: string; stack: string; note: string }[] = [
  {
    id: 'sans',
    label: 'System Sans',
    stack: 'Inter, "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
    note: 'Modern, neutral. Renders everywhere.',
  },
  {
    id: 'arial',
    label: 'Arial / Helvetica',
    stack: 'Arial, Helvetica, "Liberation Sans", sans-serif',
    note: 'The safest sans-serif for ATS parsing.',
  },
  {
    id: 'calibri',
    label: 'Calibri',
    stack: 'Calibri, Carlito, "Segoe UI", sans-serif',
    note: 'Default Word font — very common in corporate HR.',
  },
  {
    id: 'segoe',
    label: 'Segoe UI',
    stack: '"Segoe UI", "Open Sans", "Noto Sans", Arial, sans-serif',
    note: 'Clean and slightly warmer than Arial.',
  },
  {
    id: 'verdana',
    label: 'Verdana',
    stack: 'Verdana, "DejaVu Sans", Geneva, sans-serif',
    note: 'Wide and highly legible; eats horizontal space.',
  },
  {
    id: 'tahoma',
    label: 'Tahoma',
    stack: 'Tahoma, "DejaVu Sans", Verdana, sans-serif',
    note: 'Compact Verdana — good for dense resumes.',
  },
  {
    id: 'trebuchet',
    label: 'Trebuchet MS',
    stack: '"Trebuchet MS", "DejaVu Sans", Tahoma, sans-serif',
    note: 'Friendly humanist sans.',
  },
  {
    id: 'serif',
    label: 'System Serif',
    stack: 'Georgia, "Liberation Serif", "Times New Roman", serif',
    note: 'Bookish, works well for research roles.',
  },
  {
    id: 'georgia',
    label: 'Georgia',
    stack: 'Georgia, "Liberation Serif", serif',
    note: 'Reads well on screen at small sizes.',
  },
  {
    id: 'garamond',
    label: 'Garamond',
    stack: 'Garamond, "EB Garamond", "Apple Garamond", "Liberation Serif", serif',
    note: 'Elegant and compact — classic CV look.',
  },
  {
    id: 'times',
    label: 'Times New Roman',
    stack: '"Times New Roman", Times, "Liberation Serif", serif',
    note: 'Legacy-safe. Slightly dated outside academia.',
  },
  {
    id: 'cambria',
    label: 'Cambria',
    stack: 'Cambria, "Liberation Serif", Georgia, serif',
    note: 'Word-matching serif with strong stems.',
  },
]

export const FONT_STACK = (id: FontId): string =>
  FONTS.find((f) => f.id === id)?.stack ?? FONTS[0].stack

export const TEMPLATES: {
  id: TemplateId
  name: string
  blurb: string
  ats: 'excellent' | 'good'
}[] = [
  {
    id: 'classic',
    name: 'Classic',
    blurb: 'Centred header, ruled section titles. The résumé every recruiter already knows.',
    ats: 'excellent',
  },
  {
    id: 'modern',
    name: 'Modern',
    blurb: 'Left-aligned header with an accent rule. Clean, current, still single-column.',
    ats: 'excellent',
  },
  {
    id: 'executive',
    name: 'Executive',
    blurb: 'Garamond, letter-spaced small caps. Senior and academic-adjacent roles.',
    ats: 'excellent',
  },
  {
    id: 'compact',
    name: 'Compact',
    blurb: 'Tight leading and margins to fit ten years of history on one page.',
    ats: 'excellent',
  },
  {
    id: 'technical',
    name: 'Technical',
    blurb: 'Bar-marked headings, dense skill groups. Built for engineering roles.',
    ats: 'excellent',
  },
  {
    id: 'academic',
    name: 'Academic CV',
    blurb: 'Times, generous section rhythm — room for publications and teaching.',
    ats: 'good',
  },
]

export const DEFAULT_THEME: Theme = {
  template: 'modern',
  font: 'sans',
  fontSize: 10.5,
  lineHeight: 1.34,
  nameSize: 24,
  headingSize: 10,
  headingStyle: 'underline',
  headingCase: 'upper',
  pageSize: 'A4',
  marginX: 15,
  marginY: 14,
  accent: '#1e3a5f',
  textColor: '#111827',
  mutedColor: '#4b5563',
  headerAlign: 'left',
  showHeadline: true,
  bullet: 'disc',
  dateFormat: 'MMM YYYY',
  sectionGap: 9,
  entryGap: 5,
  bulletGap: 1.5,
  accentHeadings: true,
  boldTitles: true,
  italicMeta: true,
  contactWrap: true,
  uppercaseName: false,
  nameLetterSpacing: 0,
  showSectionRules: true,
  paperTint: '#ffffff',
  compactDates: false,
}

export const TEMPLATE_THEME: Record<TemplateId, Partial<Theme>> = {
  classic: {
    font: 'arial', fontSize: 10.5, lineHeight: 1.32, nameSize: 22,
    headingStyle: 'rule', headingCase: 'upper', headerAlign: 'center',
    uppercaseName: true, accent: '#1e3a5f', accentHeadings: false,
    sectionGap: 10, entryGap: 5, showSectionRules: true, bullet: 'disc',
  },
  modern: {
    font: 'sans', fontSize: 10.5, lineHeight: 1.34, nameSize: 24,
    headingStyle: 'underline', headingCase: 'upper', headerAlign: 'left',
    uppercaseName: false, accent: '#1d4ed8', accentHeadings: true,
    sectionGap: 9, entryGap: 5, showSectionRules: true, bullet: 'disc',
  },
  executive: {
    font: 'garamond', fontSize: 11, lineHeight: 1.31, nameSize: 25,
    headingStyle: 'smallcaps', headingCase: 'upper', headerAlign: 'center',
    uppercaseName: false, nameLetterSpacing: 0.04, accent: '#111827',
    accentHeadings: false, headingSize: 9.5, sectionGap: 10, entryGap: 5,
    bullet: 'dash', showSectionRules: false,
  },
  compact: {
    font: 'calibri', fontSize: 10, lineHeight: 1.24, nameSize: 20,
    headingStyle: 'block', headingCase: 'upper', headerAlign: 'left',
    accent: '#0f766e', accentHeadings: true, sectionGap: 6.5, entryGap: 3.5,
    bulletGap: 1, marginY: 12, marginX: 14, bullet: 'disc', showSectionRules: false,
  },
  technical: {
    font: 'segoe', fontSize: 10, lineHeight: 1.3, nameSize: 22,
    headingStyle: 'bar', headingCase: 'upper', headerAlign: 'left',
    accent: '#0f766e', accentHeadings: true, dateFormat: 'YYYY.MM',
    sectionGap: 8, entryGap: 4, bullet: 'square', showSectionRules: false,
  },
  academic: {
    font: 'times', fontSize: 11, lineHeight: 1.38, nameSize: 23,
    headingStyle: 'rule', headingCase: 'title', headerAlign: 'center',
    accent: '#111827', accentHeadings: false, sectionGap: 12, entryGap: 7,
    bullet: 'disc', showSectionRules: true,
  },
}

export const SECTION_PRESETS: Record<SectionKind, { title: string; layout: Section['layout']; hint: string }> = {
  summary: { title: 'Professional Summary', layout: 'stacked', hint: '3–4 lines: who you are, your strongest proof, what you want next.' },
  experience: { title: 'Professional Experience', layout: 'stacked', hint: 'Reverse-chronological. 3–5 achievement bullets per role.' },
  education: { title: 'Education', layout: 'stacked', hint: 'Most recent first. Degree, institution, year, honours.' },
  skills: { title: 'Skills', layout: 'stacked', hint: 'Group by category. Mirror the words used in the job ad.' },
  projects: { title: 'Projects', layout: 'stacked', hint: 'Side work, open source or client builds with measurable outcomes.' },
  certifications: { title: 'Certifications', layout: 'stacked', hint: 'Issuer, credential name, year. Add credential IDs if relevant.' },
  awards: { title: 'Awards & Honours', layout: 'stacked', hint: 'Award, granting body, year.' },
  publications: { title: 'Publications', layout: 'stacked', hint: 'Authors, title, venue, year, DOI or link.' },
  languages: { title: 'Languages', layout: 'inline', hint: 'Language and proficiency, e.g. English (native).' },
  custom: { title: 'Custom Section', layout: 'stacked', hint: 'Anything else — volunteering, speaking, patents.' },
}

export function blankEntry(kind: SectionKind): import('../types').Entry {
  const base = {
    id: uid('e'),
    title: '',
    organization: '',
    location: '',
    startDate: '',
    endDate: '',
    current: false,
    meta: '',
    link: '',
    bullets: [''],
    tags: [],
  }
  if (kind === 'skills' || kind === 'languages') {
    return { ...base, bullets: [], tags: [] }
  }
  if (kind === 'summary') {
    return { ...base, bullets: [''] }
  }
  return base
}

export function blankSection(kind: SectionKind): Section {
  const preset = SECTION_PRESETS[kind]
  const section: Section = {
    id: uid('s'),
    kind,
    title: preset.title,
    visible: true,
    entries: [],
    layout: preset.layout,
  }
  if (kind !== 'summary') section.entries = [blankEntry(kind)]
  return section
}

/* ------------------------------------------------------------------ */
/*  Sample resume — deliberately well-written so the ATS score is a    */
/*  realistic "good" baseline users can edit down from.                */
/* ------------------------------------------------------------------ */

const exp = (
  title: string,
  organization: string,
  location: string,
  startDate: string,
  endDate: string,
  bullets: string[],
  meta = '',
  current = false,
): import('../types').Entry => ({
  id: uid('e'),
  title,
  organization,
  location,
  startDate,
  endDate,
  current,
  meta,
  link: '',
  bullets,
  tags: [],
})

export function sampleResume(): Resume {
  return {
    id: uid('r'),
    label: 'Senior Frontend Engineer',
    updatedAt: Date.now(),
    profile: {
      fullName: 'Nur Aisyah Rahman',
      headline: 'Senior Frontend Engineer · React & TypeScript',
      email: 'aisyah.rahman@gmail.com',
      phone: '+60 12 345 6789',
      location: 'Kuala Lumpur, Malaysia',
      website: 'aisyahrahman.dev',
      linkedin: 'linkedin.com/in/aisyahrahman',
      github: 'github.com/aisyahrahman',
      extras: [],
    },
    sections: [
      {
        id: uid('s'),
        kind: 'summary',
        title: 'Professional Summary',
        visible: true,
        layout: 'stacked',
        entries: [
          exp(
            '',
            '',
            '',
            '',
            '',
            [
              'Frontend engineer with 7 years building customer-facing React and TypeScript products at scale. Led the rebuild of a checkout funnel used by 2.4M monthly users, cutting page load time 46% and lifting conversion 12%. Comfortable owning delivery end to end: design review, accessibility, CI/CD and production on-call.',
            ],
          ),
        ],
      },
      {
        id: uid('s'),
        kind: 'experience',
        title: 'Professional Experience',
        visible: true,
        layout: 'stacked',
        entries: [
          exp(
            'Senior Frontend Engineer',
            'Grab',
            'Kuala Lumpur, MY',
            '2022-04',
            '',
            [
              'Rebuilt the payments checkout in React 18 and TypeScript, reducing Largest Contentful Paint from 3.8s to 2.1s for 2.4M monthly users.',
              'Introduced a shared design system of 48 components adopted by 6 squads, cutting new-feature UI build time by roughly 30%.',
              'Raised automated test coverage from 41% to 87% with Vitest and Playwright, reducing production regressions 62% quarter over quarter.',
              'Mentored 4 mid-level engineers and ran weekly code reviews; two mentees were promoted within 12 months.',
            ],
            '',
            true,
          ),
          exp(
            'Frontend Engineer',
            'Aerodyne Group',
            'Cyberjaya, MY',
            '2019-07',
            '2022-03',
            [
              'Built a real-time drone telemetry dashboard in React and GraphQL, handling 120k events per minute with sub-200ms render latency.',
              'Migrated 180k lines from AngularJS to React over 9 months with zero customer-visible downtime.',
              'Automated the release pipeline with GitHub Actions and Docker, taking deploys from 3 hours of manual work to 11 minutes.',
            ],
          ),
        ],
      },
      {
        id: uid('s'),
        kind: 'education',
        title: 'Education',
        visible: true,
        layout: 'stacked',
        entries: [
          exp(
            'BSc (Hons) Software Engineering',
            'University Malaysia of Computer Science and Engineering',
            'Kuala Lumpur, MY',
            '2014-09',
            '2017-12',
            [],
            'First Class Honours · CGPA 3.82/4.00',
          ),
        ],
      },
      {
        id: uid('s'),
        kind: 'skills',
        title: 'Technical Skills',
        visible: true,
        layout: 'stacked',
        entries: [
          { id: uid('e'), title: 'Languages', organization: '', location: '', startDate: '', endDate: '', current: false, meta: '', link: '', bullets: [], tags: ['TypeScript', 'JavaScript (ES2022)', 'Python', 'SQL'] },
          { id: uid('e'), title: 'Frameworks & Libraries', organization: '', location: '', startDate: '', endDate: '', current: false, meta: '', link: '', bullets: [], tags: ['React 18', 'Next.js', 'Node.js', 'GraphQL', 'Tailwind CSS'] },
          { id: uid('e'), title: 'Tooling & Platforms', organization: '', location: '', startDate: '', endDate: '', current: false, meta: '', link: '', bullets: [], tags: ['AWS (S3, CloudFront, Lambda)', 'Docker', 'GitHub Actions', 'Playwright', 'Vitest', 'Figma'] },
          { id: uid('e'), title: 'Practices', organization: '', location: '', startDate: '', endDate: '', current: false, meta: '', link: '', bullets: [], tags: ['Accessibility (WCAG 2.2)', 'Core Web Vitals', 'Code review', 'Mentoring', 'Agile / Scrum'] },
        ],
      },
      {
        id: uid('s'),
        kind: 'projects',
        title: 'Selected Projects',
        visible: true,
        layout: 'stacked',
        entries: [
          exp(
            'OpenResume — open-source ATS resume builder',
            'github.com/aisyahrahman/openresume',
            '',
            '2023-01',
            '',
            [
              'Maintain a React and TypeScript resume builder with 3.1k GitHub stars and 40k annual PDF exports.',
            ],
            'React · TypeScript · Vite',
            true,
          ),
        ],
      },
    ],
    theme: { ...DEFAULT_THEME },
    target: { role: '', level: '', company: '', jobDescription: '' },
  }
}

export const SAMPLE_JD = `Senior Frontend Engineer — Fintech Platforms (Kuala Lumpur)

We are hiring a senior frontend engineer to own the customer-facing web experience for our payments products used by millions across Southeast Asia.

What you will do
- Design and build accessible, high-performance interfaces in React and TypeScript
- Own Core Web Vitals and front-end observability in production
- Collaborate with product designers to ship a consistent design system
- Improve CI/CD pipelines and automated testing (Playwright, Vitest)
- Mentor engineers and drive front-end architecture decisions
- Work closely with backend teams on GraphQL and REST API contracts

What we are looking for
- 5+ years of professional frontend experience, React and TypeScript essential
- Strong understanding of accessibility (WCAG), responsive design and browser performance
- Experience with Next.js, Node.js and modern build tooling (Vite, Webpack)
- Familiarity with AWS, Docker and GitHub Actions
- Excellent communication skills and a track record of mentoring
- Experience with A/B testing and analytics instrumentation is a plus

Nice to have
- Experience in fintech, payments or e-commerce
- Exposure to design systems at scale
- Python or Go for tooling`

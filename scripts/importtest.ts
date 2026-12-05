/**
 * Verifies PDF import against real files.
 * Run: npm run importtest
 *
 * Fixtures are real PDFs generated from HTML (single column, two column,
 * table-based) plus an image-only "scan" and a PDF exported by this app itself.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { extractPdfLines } from '../src/lib/pdfText'
import { parseResumeFromText } from '../src/lib/pdfImport'
import type { Resume } from '../src/types'

let failures = 0
let checks = 0

function check(name: string, cond: boolean, detail = '') {
  checks++
  if (cond) console.log(`  ok   ${name}`)
  else {
    failures++
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

async function load(name: string) {
  const path = resolve(`scripts/fixtures/${name}`)
  const buffer = readFileSync(path)
  const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
  const text = await extractPdfLines(data as ArrayBuffer, pdfjs as never)
  const parsed = parseResumeFromText(text, { fileName: name })
  return { text, parsed }
}

function sectionOf(resume: Resume, kind: string) {
  return resume.sections.find((s) => s.kind === kind)
}

function summarise(label: string, parsed: ReturnType<typeof parseResumeFromText>, text: { lines: unknown[]; chars: number }) {
  const r = parsed.resume
  console.log(`\n[${label}] lines=${text.lines.length} chars=${text.chars} confidence=${parsed.report.confidence.toFixed(2)}`)
  console.log(`  name="${r.profile.fullName}" email="${r.profile.email}" phone="${r.profile.phone}"`)
  console.log(`  location="${r.profile.location}" linkedin="${r.profile.linkedin}"`)
  for (const s of parsed.report.sections) {
    console.log(`  § ${s.title} [${s.kind}] entries=${s.entries} bullets=${s.bullets} words=${s.words}`)
  }
  for (const w of parsed.report.warnings) console.log(`  ! ${w}`)
  const exp = sectionOf(r, 'experience')
  if (exp) {
    for (const e of exp.entries.slice(0, 4)) {
      console.log(`    · "${e.title}" @ "${e.organization}" ${e.startDate || '??'}–${e.current ? 'present' : e.endDate || '??'} [${e.bullets.length} bullets]`)
      if (e.bullets[0]) console.log(`      ${e.bullets[0].slice(0, 90)}`)
    }
  }
}

async function main() {
  /* ---------------- single column ---------------- */
  const single = await load('single-column.pdf')
  summarise('single-column', single.parsed, single.text)
  const s = single.parsed.resume
  const exp = sectionOf(s, 'experience')!
  check('name detected', /Haziq/i.test(s.profile.fullName), s.profile.fullName)
  check('email detected', s.profile.email === 'haziq.ismail@gmail.com', s.profile.email)
  check('phone detected', s.profile.phone.replace(/\D/g, '').length >= 10, s.profile.phone)
  check('location detected', /Petaling|Malaysia/i.test(s.profile.location), s.profile.location)
  check('linkedin detected', /linkedin\.com/i.test(s.profile.linkedin), s.profile.linkedin)
  check('summary section found', Boolean(sectionOf(s, 'summary')))
  check('education found', Boolean(sectionOf(s, 'education')))
  check('skills found', Boolean(sectionOf(s, 'skills')))
  check('certifications found', Boolean(sectionOf(s, 'certifications')))
  check('3 roles parsed', exp.entries.length === 3, `${exp.entries.length}: ${exp.entries.map((e) => e.title).join(' / ')}`)
  check('first role titled correctly', /Senior Data Analyst/i.test(exp.entries[0]?.title ?? ''), exp.entries[0]?.title)
  check('company parsed', /Ninja Van/i.test(exp.entries[0]?.organization ?? ''), exp.entries[0]?.organization)
  check('dates parsed', exp.entries[0]?.startDate === '2021-03', exp.entries[0]?.startDate)
  check('current role flagged', exp.entries[0]?.current === true)
  const bullets = exp.entries.reduce((n, e) => n + e.bullets.length, 0)
  check('bullets captured (>= 5)', bullets >= 5, `${bullets}`)
  check('bullets clean of glyphs', exp.entries.every((e) => e.bullets.every((b) => !/^[•·▪]/.test(b))))
  check('bullets not split mid-sentence', exp.entries[0].bullets.every((b) => b.length > 40), JSON.stringify(exp.entries[0].bullets.map((b) => b.length)))
  const skills = sectionOf(s, 'skills')!
  const skillCount = skills.entries.reduce((n, e) => n + e.tags.length, 0)
  check('skill groups with tags', skillCount >= 8, `${skillCount}`)

  /* ---------------- two column ---------------- */
  const two = await load('two-column.pdf')
  summarise('two-column', two.parsed, two.text)
  const t = two.parsed.resume
  const tExp = sectionOf(t, 'experience')
  check('2-col: name detected', /Siti/i.test(t.profile.fullName), t.profile.fullName)
  check('2-col: email detected', /siti\.nurhaliza@/.test(t.profile.email), t.profile.email)
  check('2-col: experience parsed', Boolean(tExp) && tExp.entries.length >= 2, `${tExp?.entries.length}`)
  check('2-col: bullets found', (tExp?.entries.reduce((n, e) => n + e.bullets.length, 0) ?? 0) >= 4)
  check('2-col: skills extracted', (sectionOf(t, 'skills')?.entries.reduce((n, e) => n + e.tags.length, 0) ?? 0) >= 4)

  /* ---------------- table layout ---------------- */
  const table = await load('table-layout.pdf')
  summarise('table-layout', table.parsed, table.text)
  const tb = table.parsed.resume
  const tbExp = sectionOf(tb, 'experience')
  check('table: name detected', /ARUN|Arun/i.test(tb.profile.fullName), tb.profile.fullName)
  check('table: email detected', /arun\.suresh@/.test(tb.profile.email), tb.profile.email)
  check('table: roles parsed (>= 2)', (tbExp?.entries.length ?? 0) >= 2, `${tbExp?.entries.length}`)
  check('table: bullets found (>= 4)', (tbExp?.entries.reduce((n, e) => n + e.bullets.length, 0) ?? 0) >= 4)
  check('table: education found', Boolean(sectionOf(tb, 'education')))
  check('table: certifications found', Boolean(sectionOf(tb, 'certifications')))

  /* ---------------- app-exported PDF ---------------- */
  const exported = await load('exported.pdf')
  summarise('exported-by-app', exported.parsed, exported.text)
  const ex = exported.parsed.resume
  check('export: name', /Nur Aisyah/i.test(ex.profile.fullName), ex.profile.fullName)
  check('export: roles (>= 2)', (sectionOf(ex, 'experience')?.entries.length ?? 0) >= 2)
  check('export: skills', (sectionOf(ex, 'skills')?.entries.reduce((n, e) => n + e.tags.length, 0) ?? 0) >= 6)

  /* ---------------- scanned / image-only ---------------- */
  const scan = await load('scanned.pdf')
  console.log(`\n[scanned] chars=${scan.text.chars} confidence=${scan.parsed.report.confidence}`)
  console.log(`  warnings: ${scan.parsed.report.warnings.join(' | ')}`)
  check('scan: no crash', Array.isArray(scan.parsed.resume.sections))
  check('scan: flagged as unreadable', scan.parsed.report.confidence === 0 || scan.parsed.report.warnings.some((w) => /scan|text/i.test(w)))
  check('scan: no bogus content', scan.parsed.resume.sections.length === 0)

  console.log(`\n${checks - failures}/${checks} checks passed`)
  if (failures) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

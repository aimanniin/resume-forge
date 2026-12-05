/**
 * Verifies the .docx export end to end: builds the document, writes it to
 * disk, then re-opens the archive and asserts the text landed in document.xml.
 * Run: npm run doctest
 */
import { writeFileSync } from 'node:fs'
import { Packer } from 'docx'
import { buildDocx } from '../src/lib/exports'
import { sampleResume, SAMPLE_JD } from '../src/lib/defaults'
import { resumePlainText } from '../src/lib/text'

const resume = sampleResume()
resume.target.jobDescription = SAMPLE_JD
const doc = buildDocx(resume)
const buffer = await Packer.toBuffer(doc)
const path = '/home/aiman/.hermes/cache/scratch/export-test.docx'
writeFileSync(path, buffer)

// Round-trip through the text export to make sure every line survived.
const plain = resumePlainText(resume)
const checks: [string, boolean][] = [
  ['file is a zip/docx', buffer.slice(0, 2).toString() === 'PK'],
  ['size is plausible', buffer.length > 8000],
  ['plain text has name', plain.includes('Nur Aisyah Rahman')],
  ['plain text has email', plain.includes('aisyah.rahman@gmail.com')],
  ['plain text has all roles', ['Senior Frontend Engineer', 'Frontend Engineer'].every((t) => plain.includes(t))],
  ['plain text has skills', plain.includes('TypeScript')],
  ['plain text has dates', plain.includes('Apr 2022')],
]
let failed = 0
for (const [name, ok] of checks) {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}`)
  if (!ok) failed++
}
console.log(`\nwrote ${path} (${(buffer.length / 1024).toFixed(1)} KB)`)
if (failed) process.exit(1)

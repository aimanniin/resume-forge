/**
 * PDF text extraction.
 *
 * Kept free of any `?url`/worker wiring so it can also run under Node in the
 * import test harness: callers pass the pdfjs namespace in.
 */

export interface PdfLine {
  text: string
  /** left edge, in PDF points */
  x: number
  /** baseline, in PDF points (origin bottom-left) */
  y: number
  page: number
  /** largest font size on the line */
  size: number
  /** true when any run on the line uses a bold face */
  bold: boolean
  /** how many segments shared this visual row */
  columns: number
  /** index of this segment within its row, left to right */
  segment?: number
}

export interface PdfTextResult {
  lines: PdfLine[]
  pages: number
  chars: number
}

interface PdfTextItem {
  str: string
  transform: number[]
  width: number
  height: number
  fontName?: string
}

interface PdfJsLike {
  getDocument: (src: { data: Uint8Array } | { url: string }) => {
    promise: Promise<{
      numPages: number
      getPage: (n: number) => Promise<{
        getTextContent: () => Promise<{ items: unknown[]; styles?: Record<string, { fontFamily?: string }> }>
      }>
    }>
  }
}

export async function extractPdfLines(
  data: ArrayBuffer,
  pdfjs: PdfJsLike,
): Promise<PdfTextResult> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise
  const lines: PdfLine[] = []
  let chars = 0

  for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
    const page = await doc.getPage(pageNo)
    const content = await page.getTextContent()
    const items = (content.items as PdfTextItem[]).filter((it) => typeof it.str === 'string' && it.str.length > 0)
    if (!items.length) continue

    // Bucket by baseline. PDF text items on the same visual line share a y
    // value; the tolerance handles sub-pixel baseline drift between fonts.
    const buckets: { y: number; items: PdfTextItem[] }[] = []
    for (const item of items) {
      const y = item.transform[5]
      const size = Math.abs(item.transform[3]) || item.height || 10
      const bucket = buckets.find((b) => Math.abs(b.y - y) <= Math.max(1.5, size * 0.4))
      if (bucket) {
        bucket.items.push(item)
        bucket.y = (bucket.y + y) / 2
      } else {
        buckets.push({ y, items: [item] })
      }
    }

    buckets.sort((a, b) => b.y - a.y)

    for (const bucket of buckets) {
      const sorted = bucket.items.slice().sort((a, b) => a.transform[4] - b.transform[4])

      // Split a visual row into segments at column gutters. Emitting one line
      // per segment keeps sidebars from being glued onto body text, and lets
      // the parser work out columns from x positions.
      const segments: { text: string; x: number; size: number; bold: boolean }[] = []
      let current: { text: string; x: number; size: number; bold: boolean } | null = null
      let prevEnd = -Infinity

      for (const item of sorted) {
        const x = item.transform[4]
        const itemSize = Math.abs(item.transform[3]) || item.height || 10
        const bold = /bold|black|heavy|semibold|demi/i.test(item.fontName ?? '')
        const gap = prevEnd > -Infinity ? x - prevEnd : 0
        const isGutter = gap > Math.max(itemSize * 2.2, 24)

        if (!current || isGutter) {
          if (current) segments.push(current)
          current = { text: item.str, x, size: itemSize, bold }
        } else {
          if (gap > itemSize * 0.85) current.text += '  '
          else if (gap > itemSize * 0.12) current.text += ' '
          current.text += item.str
          current.size = Math.max(current.size, itemSize)
          current.bold = current.bold || bold
        }
        prevEnd = x + item.width
      }
      if (current) segments.push(current)

      segments.forEach((segment, index) => {
        const cleaned = segment.text.replace(/\s+$/, '')
        if (!cleaned.trim()) return
        chars += cleaned.trim().length
        lines.push({
          text: cleaned,
          x: segment.x,
          y: bucket.y,
          page: pageNo,
          size: segment.size || 10,
          bold: segment.bold,
          columns: segments.length > 1 ? segments.length : 1,
          segment: index,
        })
      })
    }
  }

  return { lines, pages: doc.numPages, chars }
}

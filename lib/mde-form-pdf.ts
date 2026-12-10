/**
 * Maryland tests print on MDE's own PDF: the blank "Maryland Catchment Basin and Containment Sump Test Report"
 * (March 2017) is loaded, the tech's entries are typed at each field's position, boxes are ticked, the signature is
 * placed on the signature line. The blank's fillable widgets are dropped (so the result can't be edited) and its check
 * boxes, which only exist as widgets, are redrawn in the same places. The form holds 6 buckets/sumps (3 per page); a test with
 * more gets another copy of the 2-page form.
 */
import { PDFDocument, PDFName, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { type TestRow, type ItemRow, type ItemKind, itemTitle, printTime, RPS_COMPANY } from '@/lib/containment-test'
import { MDE_FORM_BLANK_B64 } from '@/lib/mde-form-blank'

const INK = rgb(0.04, 0.18, 0.54)
/** Field boxes on the blank, in PDF points: [x1, y1, x2, y2]. */
type R = [number, number, number, number]
const HEAD: Record<string, R> = {
  facility_id: [169, 637, 292, 648], facility_name: [137, 624, 305, 636], owner_name: [368, 623, 545, 635],
  address: [148, 611, 306, 623], owner_address: [382, 611, 544, 623], city: [96, 598, 155, 612], zip: [259, 598, 297, 612],
  owner_city: [335, 596, 394, 610], owner_state: [424, 597, 475, 611], owner_zip: [502, 597, 541, 611], owner_phone: [434, 583, 542, 598],
  company: [155, 571, 304, 584], company_phone: [210, 559, 302, 572], test_date: [117, 522, 206, 534], weather: [298, 522, 386, 534], temperature: [452, 522, 545, 534],
}
const COL_X = [145, 277, 412], COL_W = 130, BOX_X = [149, 282, 416]
/** Row positions (y of the field's bottom edge) for the three columns on each page. */
const ROWS = [
  { product: 485, kinds: { spill_bucket: 461, stage1_bucket: 449, udc: 436, stp: 411, tank_top: 399, transition: 386, vent_riser: 373, other: 361 } as Record<ItemKind, number>, disp: 422, describe: 347, sw: 332, dw: 319, startLevel: 257, startTime: 243, endLevel: 229, endTime: 217, change: 203, pf: 191, reported: 178 },
  { product: 716, kinds: { spill_bucket: 691, stage1_bucket: 678, udc: 666, stp: 640, tank_top: 628, transition: 615, vent_riser: 603, other: 590 } as Record<ItemKind, number>, disp: 653, describe: 577, sw: 565, dw: 553, startLevel: 487, startTime: 474, endLevel: 460, endTime: 447, change: 434, pf: 422, reported: 409 },
]
const PASS_X = [161, 293, 426], FAIL_X = [214, 345, 480], CERT_Y = [329, 314, 298]

const fmtDate = (d: string | null | undefined) => { if (!d) return ''; const [y, m, dd] = d.split('-'); return y && m && dd ? `${m}/${dd}/${y}` : d }
/** Standard fonts only cover WinAnsi: swap the few marks techs type that are outside it. */
const clean = (v: string) => v.replace(/[“”″]/g, '"').replace(/[‘’′]/g, "'").replace(/[–—]/g, '-').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')

function put(page: PDFPage, font: PDFFont, value: string | null | undefined, r: R, opts: { size?: number; center?: boolean } = {}) {
  const text = clean((value ?? '').trim()); if (!text) return
  const w = r[2] - r[0]; let size = opts.size ?? 9
  while (size > 5 && font.widthOfTextAtSize(text, size) > w - 2) size -= 0.5
  const tw = font.widthOfTextAtSize(text, size)
  page.drawText(text, { x: opts.center ? r[0] + (w - tw) / 2 : r[0] + 2, y: r[1] + 2.5, size, font, color: INK })
}
/** An empty check box where the blank's widget was (8.5 pt square), then optionally its tick. */
function box(page: PDFPage, x: number, y: number, on = false) {
  page.drawRectangle({ x, y: y + 1, width: 8.5, height: 8.5, borderColor: rgb(0, 0, 0), borderWidth: 0.8 })
  if (on) tick(page, x, y)
}
function tick(page: PDFPage, x: number, y: number) {
  page.drawLine({ start: { x: x + 1.2, y: y + 2.2 }, end: { x: x + 7.3, y: y + 8.3 }, thickness: 1.4, color: INK })
  page.drawLine({ start: { x: x + 1.2, y: y + 8.3 }, end: { x: x + 7.3, y: y + 2.2 }, thickness: 1.4, color: INK })
}
function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const out: string[] = []
  for (const para of clean(text).split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) > width && line) { out.push(line); line = word } else line = next
    }
    out.push(line)
  }
  return out
}
const productOf = (i: ItemRow) => i.product || (i.kind === 'udc' || i.kind === 'other' ? '' : i.label) || ''

async function fillCopy(t: TestRow, items: ItemRow[], comments: string): Promise<PDFDocument> {
  const doc = await PDFDocument.load(Buffer.from(MDE_FORM_BLANK_B64, 'base64'))
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const pages = doc.getPages()
  const p1 = pages[0], p2 = pages[1]
  for (const pg of pages) pg.node.delete(PDFName.of('Annots'))
  doc.catalog.delete(PDFName.of('AcroForm'))
  // Every box on the form, empty: 3 columns x (8 kinds, 2 constructions, pass, fail) per page, the "Reported to MDE" box, and the 3 certifications.
  ;[p1, p2].forEach((pg, k) => {
    const row = ROWS[k]
    for (let c = 0; c < 3; c++) {
      for (const y of Object.values(row.kinds)) box(pg, BOX_X[c], y)
      box(pg, BOX_X[c], row.sw); box(pg, BOX_X[c], row.dw); box(pg, PASS_X[c], row.pf); box(pg, FAIL_X[c], row.pf)
    }
    box(pg, 161, row.reported)
  })
  for (const y of CERT_Y) box(p2, 73, y)

  const head: Record<string, string | null> = {
    facility_id: t.facility_id, facility_name: t.facility_name || t.site_number, owner_name: t.owner_name, address: t.address, owner_address: t.owner_address,
    city: t.city, zip: t.zip, owner_city: t.owner_city, owner_state: t.owner_state, owner_zip: t.owner_zip, owner_phone: t.owner_phone,
    company: RPS_COMPANY.name, company_phone: RPS_COMPANY.phone, test_date: fmtDate(t.test_date), weather: t.weather, temperature: t.temperature,
  }
  for (const k of Object.keys(HEAD)) put(p1, font, head[k], HEAD[k])

  items.slice(0, 6).forEach((it, n) => {
    const pg = n < 3 ? p1 : p2, row = ROWS[n < 3 ? 0 : 1], c = n % 3, x = COL_X[c]
    const cell = (y: number): R => [x, y, x + COL_W, y + 12]
    put(pg, font, productOf(it), cell(row.product), { center: true })
    tick(pg, BOX_X[c], row.kinds[it.kind])
    if (it.kind === 'udc') put(pg, font, it.label, [BOX_X[c] + 8, row.disp, BOX_X[c] + 46, row.disp + 11])
    if (it.kind === 'other') put(pg, font, it.kind_other || it.label, [BOX_X[c], row.describe + 2, BOX_X[c] + 120, row.describe + 13])
    if (it.construction === 'sw') tick(pg, BOX_X[c], row.sw)
    if (it.construction === 'dw') tick(pg, BOX_X[c], row.dw)
    put(pg, font, it.start_reading, cell(row.startLevel), { center: true })
    put(pg, font, printTime(it.start_time), cell(row.startTime), { center: true })
    put(pg, font, it.end_reading, cell(row.endLevel), { center: true })
    put(pg, font, printTime(it.end_time), cell(row.endTime), { center: true })
    put(pg, font, it.level_change, cell(row.change), { center: true })
    if (it.result === 'pass') tick(pg, PASS_X[c], row.pf)
    if (it.result === 'fail') tick(pg, FAIL_X[c], row.pf)
  })
  // One "Reported to MDE" line per page: the first failed item on that page that has a report time.
  ;[items.slice(0, 3), items.slice(3, 6)].forEach((group, k) => {
    const rep = group.find(i => i.result === 'fail' && i.failure_reported_at?.trim())?.failure_reported_at?.trim(); if (!rep) return
    const pg = k ? p2 : p1, y = ROWS[k].reported, m = rep.match(/^(\S+)\s+(.+)$/)
    tick(pg, 161, y)
    put(pg, font, m ? m[1] : rep, [284, y, 361, y + 11]); put(pg, font, m ? m[2] : '', [403, y, 481, y + 11])
  })

  // Page 2: certification, name, signature, comments.
  const type = t.tester_cert_type ?? 'mde_tech', cert = (t.tester_cert ?? '').trim()
  const parts = cert.replace(/^MDIC-?/i, '').split('-')
  if (type === 'mde_tech') { tick(p2, 73, CERT_Y[0]); put(p2, font, parts[0], [209, 328, 238, 339], { center: true }); put(p2, font, parts[1], [240, 329, 268, 340], { center: true }) }
  else if (type === 'mde_inspector') { tick(p2, 73, CERT_Y[1]); put(p2, font, parts[0], [209, 314, 238, 325], { center: true }); put(p2, font, parts[1], [240, 315, 268, 326], { center: true }) }
  else { tick(p2, 73, CERT_Y[2]); put(p2, font, cert, [223, 299, 317, 310]) }
  put(p2, font, t.tester_name, [171, 265, 308, 277])
  if (t.signature?.startsWith('data:image/png;base64,')) {
    try {
      const img = await doc.embedPng(Buffer.from(t.signature.slice(22), 'base64'))
      const maxW = 128, maxH = 26, k = Math.min(maxW / img.width, maxH / img.height)
      p2.drawImage(img, { x: 424, y: 263, width: img.width * k, height: img.height * k })
    } catch { /* an unreadable signature image leaves the line blank */ }
  }
  wrap(font, comments, 9, 462).slice(0, 9).forEach((line, k) => p2.drawText(line, { x: 76, y: 224 - k * 11.5, size: 9, font, color: INK }))

  return doc
}

/** The finished MDE report as a PDF buffer. */
export async function renderMdePdf(t: TestRow, items: ItemRow[]): Promise<Buffer> {
  const comments = [t.comments?.trim(), ...items.filter(i => i.notes?.trim()).map(i => `${itemTitle(i)}: ${i.notes!.trim()}`)].filter(Boolean).join('\n')
  const groups: ItemRow[][] = []
  for (let k = 0; k < Math.max(items.length, 1); k += 6) groups.push(items.slice(k, k + 6))
  const out = await PDFDocument.create()
  out.setTitle(`${t.site_number ?? ''} MDE containment test ${t.test_date}`); out.setAuthor(RPS_COMPANY.name)
  for (const g of groups) {
    const copy = await fillCopy(t, g, comments)
    const src = await PDFDocument.load(await copy.save())
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p)
  }
  return Buffer.from(await out.save())
}

/**
 * The OPW FlexWorks warranty registration prints on OPW's own sheet: the blank WRF-0001 is loaded, the entries are typed
 * on its lines, the Yes / No and option boxes are ticked where the blank already draws them, and the signature goes on
 * the signature line. Only the form page is kept; the blank's second page is the fold-and-mail back.
 *
 * Every position below is in PDF points measured off the blank (576 x 792): a box is the lower-left corner of its
 * check-box mark, a line is [x where writing starts, y of the rule, x where the rule ends].
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { type OpwWarrantyRow, QUESTION_IDS, CHECK_LISTS, TFA_COUNTS, RPS_CONTRACTOR, storeLine, addressLines, fmtDate } from '@/lib/opw-warranty'
import { OPW_WARRANTY_BLANK_B64 } from '@/lib/opw-warranty-blank'

export async function loadOpwWarranty(admin: SupabaseClient, id: string, companyId: string): Promise<OpwWarrantyRow | null> {
  const { data } = await admin.from('opw_warranty_forms').select('*').eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!data) return null
  const r = data as OpwWarrantyRow
  return { ...r, answers: r.answers ?? {}, pipe_sizes: r.pipe_sizes ?? [], pipe_types: r.pipe_types ?? [], fittings: r.fittings ?? [], fuels: r.fuels ?? [] }
}

const INK = rgb(0.04, 0.18, 0.54)
type Line = [number, number, number]
const LINES: Record<string, Line> = {
  contractor_name: [68, 670.5, 281.5], contractor_address: [80, 656.2, 281.5], contractor_city: [37, 641.5, 281.5],
  contractor_email: [68, 626.8, 281.5], contractor_fax: [58, 613.3, 281.5], contractor_phone: [71, 598.8, 281.5], cert_expiration: [218, 584.3, 281.5],
  site_name: [326, 670.5, 539.2], site_address: [338, 656.2, 539.2], site_city: [295, 641.5, 539.2],
  install_date: [380, 612.4, 539.2], distributor: [353, 596.4, 539.2],
  pipe_date_code: [384, 259.2, 532], fuel_other: [463.5, 209.2, 520.5], sign_date: [62, 51.9, 300],
}
/** Yes / No questions: [x of the Yes box, x of the No box, y]. */
const YES_NO: Record<string, [number, number, number]> = {
  ts1: [261.9, 276.7, 503.4], ts2: [261.9, 276.7, 491.4], ts4: [263, 277.8, 455.2],
  ts5: [516.9, 531.7, 504.5], ts6: [516.9, 531.7, 484], ts7: [516.9, 531.7, 472], ts8: [516.9, 531.7, 460.4], ts9: [516.9, 531.7, 448.4],
  ds1: [261.4, 276.1, 387.2], ds2: [261.4, 276.1, 375.2], ds3: [261.4, 276.1, 363.2],
  ds4: [516.4, 531.2, 385], ds5: [516.4, 531.2, 373], ds6: [516.4, 531.2, 361],
  es1: [261.9, 276.7, 307.5], es2: [261.9, 276.7, 295.5], es3: [514.9, 529.6, 307.3], es4: [515.9, 530.7, 295.3],
  fp5: [182.3, 210.6, 196.3],
  fp6: [258.2, 270.7, 177.9], fp7: [258.2, 270.8, 166.4], fp8: [258.2, 270.8, 154.8], fp9: [258.2, 270.8, 143.3], fp10: [258.2, 270.8, 131.8], fp11: [258.2, 270.8, 120.3],
  fp12: [513.5, 528.3, 179], fp13: [514.6, 527.3, 167.5], fp14: [514.6, 527.3, 156], fp15: [514.6, 527.3, 144.5], fp16: [514.6, 527.3, 133], fp17: [514.6, 527.3, 121.5],
}
/** The option boxes under Flexible Piping: [x, y]. */
const BOXES: Record<'pipe_sizes' | 'pipe_types' | 'fittings' | 'fuels', Record<string, [number, number]>> = {
  pipe_sizes: { '3/4': [156.7, 258.8], '1': [190, 258.8], '1-1/2': [217.5, 258.8], '2': [257, 258.8], '3': [284.4, 258.8], '4': [311.8, 258.8] },
  pipe_types: { fw_sw: [188.7, 246.3], fw_dw: [316, 246.3], axp: [444, 246.3], bl_sw: [189.1, 233.8], bl_dw: [268.2, 233.8], kiwa_sw: [350.1, 233.8], kiwa_dw: [417.1, 233.8] },
  fittings: { coaxial: [162.6, 221.3], swivel: [207.1, 221.3], sbc: [248.6, 221.3], dpc: [340.4, 221.3], barbed: [441.8, 221.3], stainless: [487.7, 221.3] },
  fuels: { gasoline: [153.1, 208.8], gasohol: [193.4, 208.8], methanol: [234.3, 208.8], ethanol: [277.9, 208.8], diesel: [316.4, 208.8], kerosene: [350.7, 208.8], fuel_oil: [395.4, 208.8], other: [434.5, 208.8] },
}
/** Tank sumps question 3: the two short blanks in "___(1)___(2)", [x, y] of where the mark starts. */
const TFA: Record<string, [number, number]> = { '1': [246.6, 481.4], '2': [264.6, 481.4] }
/** Questions and boxes in lib/opw-warranty.ts that have no position above (the test wants none). */
export function opwUnplaced(): string[] {
  return [...QUESTION_IDS.filter(id => !YES_NO[id]), ...CHECK_LISTS.flatMap(c => c.options.filter(o => !BOXES[c.key][o.value]).map(o => `${c.key}:${o.value}`)), ...TFA_COUNTS.filter(n => !TFA[n]).map(n => `tfa:${n}`)]
}
const SIGNATURE = { x: 124, y: 63.5, w: 200, h: 18 }

/** Standard fonts only cover WinAnsi: swap the few marks people type that are outside it. */
const clean = (v: string) => v.replace(/[“”″]/g, '"').replace(/[‘’′]/g, "'").replace(/[–—]/g, '-').replace(/[^\x20-\x7E\xA0-\xFF]/g, '')

/** Writing on a rule: sits just above it and shrinks to fit the line. */
function write(page: PDFPage, font: PDFFont, value: string | null | undefined, [x, y, end]: Line, size = 9.5) {
  const text = clean((value ?? '').replace(/\s+/g, ' ').trim()); if (!text) return
  const w = end - x - 2
  while (size > 5 && font.widthOfTextAtSize(text, size) > w) size -= 0.25
  page.drawText(text, { x, y: y + 2.2, size, font, color: INK })
}
/** A check mark through one of the blank's boxes (the box itself is about 5.5 pt square and already printed). */
function tick(page: PDFPage, x: number, y: number) {
  const opts = { thickness: 1.25, color: INK }
  page.drawLine({ start: { x: x + 1.3, y: y + 4 }, end: { x: x + 3.2, y: y + 1.8 }, ...opts })
  page.drawLine({ start: { x: x + 3.2, y: y + 1.8 }, end: { x: x + 7.4, y: y + 8.2 }, ...opts })
}

export async function renderOpwWarrantyPdf(r: OpwWarrantyRow): Promise<Buffer> {
  const doc = await PDFDocument.load(Buffer.from(OPW_WARRANTY_BLANK_B64, 'base64'))
  while (doc.getPageCount() > 1) doc.removePage(doc.getPageCount() - 1)
  doc.setTitle(`OPW Warranty Registration ${storeLine(r)}`.trim()); doc.setAuthor(RPS_CONTRACTOR.name)
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const page = doc.getPage(0)

  const [street, city] = addressLines(r.site_address)
  const head: Record<string, string | null> = {
    contractor_name: r.contractor_name, contractor_address: r.contractor_address, contractor_city: r.contractor_city,
    contractor_email: r.contractor_email, contractor_fax: r.contractor_fax, contractor_phone: r.contractor_phone, cert_expiration: r.cert_expiration,
    site_name: storeLine(r), site_address: street, site_city: city, install_date: fmtDate(r.install_date), distributor: r.distributor,
    sign_date: fmtDate(r.sign_date),
  }
  for (const k of Object.keys(head)) write(page, font, head[k], LINES[k])
  write(page, font, r.pipe_date_code, LINES.pipe_date_code, 8.5)
  if (r.fuels.includes('other')) write(page, font, r.fuel_other, LINES.fuel_other, 7.5)

  for (const [id, [yes, no, y]] of Object.entries(YES_NO)) {
    const a = r.answers[id]
    if (a === 'yes') tick(page, yes, y); else if (a === 'no') tick(page, no, y)
  }
  for (const key of Object.keys(BOXES) as (keyof typeof BOXES)[]) for (const v of r[key]) { const at = BOXES[key][v]; if (at) tick(page, at[0], at[1]) }
  if (r.tfa_count && TFA[r.tfa_count]) tick(page, TFA[r.tfa_count][0], TFA[r.tfa_count][1])

  if (r.signature?.startsWith('data:image/png;base64,')) {
    try {
      const img = await doc.embedPng(Buffer.from(r.signature.slice(22), 'base64'))
      const k = Math.min(SIGNATURE.w / img.width, SIGNATURE.h / img.height)
      page.drawImage(img, { x: SIGNATURE.x, y: SIGNATURE.y, width: img.width * k, height: img.height * k })
    } catch { /* an unreadable signature image leaves the line blank */ }
  }
  return Buffer.from(await doc.save())
}

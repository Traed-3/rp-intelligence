/**
 * A tank chart drawn from the table on file, laid out like a manufacturer's calibration chart: dipstick inches and
 * gallons in column pairs, read top to bottom then across, with the 93% line (droptube Step 2) and the 95% limit marked.
 *
 * It is what the techs print when the file on record is not a picture of the chart (a printed email that turned the
 * chart into lines of typed numbers), when the chart was typed in by hand, or whenever a clean copy is wanted.
 * The original file stays the record; the sheet says where its numbers came from.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Document, Page, Text, View, Image, StyleSheet, Font, renderToBuffer } from '@react-pdf/renderer'
import { type TankChartRow, type ChartPoint, chartSize, gal, inch, inchFraction, inchesAt, outOfOrder } from '@/lib/tank-charts'
import { ULLAGE_FACTOR, MAX_SHUTOFF_PCT } from '@/lib/droptube'

Font.registerHyphenationCallback(word => [word])

const INK = '#152237', RULE = '#b9c1cd', MUTED = '#5b6677', HEAD = '#1f2933'
const MARK93 = '#fde68a', MARK95 = '#fecaca', ODD = '#e5e7eb'
const COLS = 6, FIRST_ROWS = 56, ROWS = 60

const s = StyleSheet.create({
  page: { paddingTop: 26, paddingBottom: 38, paddingHorizontal: 30, fontSize: 7.5, fontFamily: 'Helvetica', color: INK },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderBottomWidth: 1.5, borderBottomColor: HEAD, paddingBottom: 6, marginBottom: 8 },
  logo: { height: 26, objectFit: 'contain' },
  co: { fontFamily: 'Helvetica-Bold', fontSize: 11, color: HEAD, letterSpacing: 0.5 },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 14, color: HEAD, textAlign: 'right' },
  sub: { fontSize: 8, color: MUTED, textAlign: 'right', marginTop: 2 },
  name: { fontFamily: 'Helvetica-Bold', fontSize: 12, color: HEAD, marginBottom: 2 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  fact: { marginRight: 14, fontSize: 8.5 },
  factLbl: { color: MUTED },
  marks: { flexDirection: 'row', marginBottom: 8 },
  mark: { flex: 1, flexDirection: 'row', alignItems: 'center', borderWidth: 0.8, borderColor: RULE, paddingVertical: 4, paddingHorizontal: 6, marginRight: 6 },
  swatch: { width: 10, height: 10, marginRight: 5, borderWidth: 0.5, borderColor: RULE },
  markTxt: { fontSize: 8.5 },
  bold: { fontFamily: 'Helvetica-Bold' },
  grid: { flexDirection: 'row', borderTopWidth: 0.8, borderLeftWidth: 0.8, borderColor: RULE },
  col: { flex: 1, borderRightWidth: 0.8, borderColor: RULE },
  hdr: { flexDirection: 'row', backgroundColor: HEAD, color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 6.5 },
  hIn: { width: '48%', textAlign: 'center', paddingVertical: 2.5 },
  hGal: { width: '52%', textAlign: 'center', paddingVertical: 2.5 },
  row: { flexDirection: 'row', borderBottomWidth: 0.4, borderBottomColor: RULE, height: 10.5 },
  cIn: { width: '48%', textAlign: 'center', fontSize: 7, lineHeight: 1, paddingTop: 2, borderRightWidth: 0.4, borderRightColor: RULE },
  cGal: { width: '52%', textAlign: 'center', fontSize: 7, lineHeight: 1, paddingTop: 2 },
  note: { fontSize: 7, color: MUTED, marginTop: 6, lineHeight: 1.3 },
  foot: { position: 'absolute', bottom: 14, left: 30, right: 30, borderTopWidth: 0.6, borderTopColor: RULE, paddingTop: 4, fontSize: 6.5, color: MUTED, flexDirection: 'row', justifyContent: 'space-between' },
})

let LOGO: Buffer | null | undefined
function logo(): Buffer | null {
  if (LOGO !== undefined) return LOGO
  for (const p of [join(process.cwd(), 'public', 'rp-logo-llc-flat.png'), join(process.cwd(), '..', 'public', 'rp-logo-llc-flat.png')]) {
    try { LOGO = readFileSync(p); return LOGO } catch { /* try next */ }
  }
  LOGO = null
  return LOGO
}

/** The table split into pages of columns, read top to bottom then across. */
export function sheetPages(points: ChartPoint[]): ChartPoint[][][] {
  const pages: ChartPoint[][][] = []
  let k = 0
  while (k < points.length) {
    const rows = pages.length === 0 ? FIRST_ROWS : ROWS
    const cols: ChartPoint[][] = []
    for (let c = 0; c < COLS && k < points.length; c++) { cols.push(points.slice(k, k + rows)); k += rows }
    pages.push(cols)
  }
  return pages
}

/** Where the numbers came from, for the foot of every page. */
function source(r: TankChartRow): string {
  const from = r.file_name ? `the chart on file: ${r.file_name}${r.page && r.page > 1 ? `, page ${r.page}` : ''}` : 'a chart typed in by hand'
  return `Made in RP Intelligence from ${from}`
}

export function ChartSheetDoc({ r }: { r: TankChartRow }) {
  const pts = r.points ?? []
  const cap = r.capacity_gallons === null ? null : Number(r.capacity_gallons)
  const g93 = cap ? Math.floor(cap * ULLAGE_FACTOR) : null, g95 = cap ? Math.floor(cap * MAX_SHUTOFF_PCT / 100) : null
  const at93 = inchesAt(pts, g93), at95 = inchesAt(pts, g95)
  const odd = new Set(outOfOrder(pts).map(p => p[0]))
  const bg = (p: ChartPoint) => at93 && p[0] === at93.inches ? MARK93 : at95 && p[0] === at95.inches ? MARK95 : odd.has(p[0]) ? ODD : undefined
  const pages = sheetPages(pts)
  const img = logo()
  const facts: [string, string][] = [
    ['Manufacturer', r.manufacturer ?? ''],
    ['Max gallons', cap ? gal(cap) : ''],
    ['Nominal', r.nominal_gallons && Number(r.nominal_gallons) !== cap ? gal(r.nominal_gallons) : ''],
    ['Diameter', r.diameter_in ? inch(r.diameter_in) : ''],
    ['Length', r.length_in ? inch(r.length_in) : ''],
  ]
  const computerRead = r.read_status === 'read'

  return (
    <Document title={`Tank chart - ${r.title}`} author="Rappahannock Petroleum LLC">
      {(pages.length ? pages : [[]]).map((cols, n) => (
        <Page key={n} size="LETTER" style={s.page}>
          <View style={s.head}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
            {img ? <Image src={img} style={s.logo} /> : <Text style={s.co}>RAPPAHANNOCK PETROLEUM LLC</Text>}
            <View>
              <Text style={s.title}>TANK CHART</Text>
              <Text style={s.sub}>{chartSize(r)}</Text>
            </View>
          </View>

          {n === 0 && (<>
            <Text style={s.name}>{r.title}</Text>
            <View style={s.facts}>
              {facts.filter(([, v]) => v).map(([l, v]) => <Text key={l} style={s.fact}><Text style={s.factLbl}>{l}: </Text><Text style={s.bold}>{v}</Text></Text>)}
            </View>
            {cap && pts.length > 0 && (
              <View style={s.marks}>
                <View style={s.mark}><View style={[s.swatch, { backgroundColor: MARK93 }]} /><Text style={s.markTxt}>93% = {gal(g93)} gal: <Text style={s.bold}>{at93 ? `${inchFraction(at93.inches)}"` : 'not on this chart'}</Text>{at93 ? ` (line ${gal(at93.gallons)} gal)` : ''}</Text></View>
                <View style={[s.mark, { marginRight: 0 }]}><View style={[s.swatch, { backgroundColor: MARK95 }]} /><Text style={s.markTxt}>95% limit = {gal(g95)} gal: <Text style={s.bold}>{at95 ? `${inchFraction(at95.inches)}"` : 'not on this chart'}</Text>{at95 ? ` (line ${gal(at95.gallons)} gal)` : ''}</Text></View>
              </View>
            )}
          </>)}
          {n > 0 && <Text style={[s.name, { fontSize: 9 }]}>{r.title} (continued)</Text>}

          {pts.length === 0 ? <Text style={s.note}>No chart lines on file yet.</Text> : (
            <View style={s.grid}>
              {Array.from({ length: COLS }, (_, c) => cols[c] ?? []).map((col, c) => (
                <View key={c} style={s.col}>
                  <View style={s.hdr}><Text style={s.hIn}>INCHES</Text><Text style={s.hGal}>GALLONS</Text></View>
                  {col.map(p => (
                    <View key={p[0]} style={[s.row, bg(p) ? { backgroundColor: bg(p) } : {}]}>
                      <Text style={s.cIn}>{inchFraction(p[0])}</Text>
                      <Text style={s.cGal}>{gal(p[1])}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}

          {n === pages.length - 1 && (
            <Text style={s.note}>
              {computerRead ? 'These lines were read off the original chart by the computer. Check a few against the original before relying on them. ' : ''}
              {odd.size ? 'Gray lines are out of order on the original (probably a typo); the droptube look-up skips them. ' : ''}
              {r.notes ? `Note: ${r.notes}` : ''}
            </Text>
          )}

          <View style={s.foot} fixed>
            <Text>{source(r)}</Text>
            <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
          </View>
        </Page>
      ))}
    </Document>
  )
}

export async function renderChartSheet(r: TankChartRow): Promise<Buffer> {
  return Buffer.from(await renderToBuffer(<ChartSheetDoc r={r} />))
}

export const chartSheetFileName = (r: TankChartRow) => `Tank chart ${r.capacity_gallons ? `${gal(r.capacity_gallons)} gal` : ''} ${r.title}`.replace(/[^\w ,.\-()]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) + '.pdf'

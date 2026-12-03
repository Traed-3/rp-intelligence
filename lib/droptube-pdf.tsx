/**
 * The finished droptube installation as a PDF: page 1 is the "Droptube Measurements Results" sheet (site, results box,
 * the two drawings, step 5 checks, the OPW 71SO worksheet when it was filled in), then the required photos two to a page
 * under the caption the procedure gives each one. RP navy and gold.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { Document, Page, Text, View, Image, StyleSheet, Font, renderToBuffer } from '@react-pdf/renderer'
import {
  type DroptubeRow, CHECKS, PHOTO_SLOTS, OPW_FIELDS, OPW_NOTE, DROPTUBE_BUCKET, MAX_SHUTOFF_PCT,
  brandLabel, showIn, showGal, cutMarks, BOTTOM_GAP, opwCalc, opwUsed, photosIn, storeLine, fmtDate,
} from '@/lib/droptube'
import { droptubeTank, droptubeLayout } from '@/lib/form-diagram'
import { PdfDiagram } from '@/lib/form-diagram-pdf'

export async function loadDroptube(admin: SupabaseClient, id: string, companyId: string): Promise<DroptubeRow | null> {
  const { data } = await admin.from('droptube_installs').select('*').eq('id', id).eq('company_id', companyId).maybeSingle()
  return (data as DroptubeRow | null) ?? null
}

Font.registerHyphenationCallback(word => [word])

const NAVY = '#14305a', GOLD = '#b07c0c', INK = '#152237', RULE = '#c3cad6', TINT = '#f3f6fb', PEN = '#0b2f8a', MUTED = '#5b6677'
const s = StyleSheet.create({
  page: { paddingTop: 30, paddingBottom: 40, paddingHorizontal: 40, fontSize: 9, fontFamily: 'Helvetica', color: INK },
  top: { height: 7, backgroundColor: NAVY, borderBottomWidth: 2.5, borderBottomColor: GOLD, marginBottom: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 10 },
  co: { fontFamily: 'Helvetica-Bold', fontSize: 12, color: NAVY, letterSpacing: 0.6 },
  coSub: { fontSize: 7.5, color: MUTED, marginTop: 2 },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 15, color: NAVY, textAlign: 'right', lineHeight: 1.15 },
  band: { backgroundColor: NAVY, color: '#fff', paddingVertical: 4, paddingHorizontal: 8, fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 0.5, marginTop: 9 },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.6, borderBottomColor: RULE, minHeight: 17.5 },
  lbl: { fontSize: 8, textTransform: 'uppercase' },
  val: { backgroundColor: TINT, alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 6 },
  pen: { fontFamily: 'Helvetica-Bold', color: PEN, fontSize: 10 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
  dotTxt: { color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 8.5 },
  box: { width: 10, height: 10, borderWidth: 0.9, borderColor: INK, marginRight: 6, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 6, height: 6, backgroundColor: PEN },
  photo: { width: '100%', height: 292, objectFit: 'contain', backgroundColor: TINT },
  cap: { fontSize: 9, marginTop: 4, marginBottom: 12, lineHeight: 1.3 },
  foot: { position: 'absolute', bottom: 16, left: 40, right: 40, borderTopWidth: 0.8, borderTopColor: RULE, paddingTop: 5, fontSize: 7, color: MUTED, flexDirection: 'row', justifyContent: 'space-between' },
})

const Head = ({ sub }: { sub: string }) => (<>
  <View style={s.top} fixed />
  <View style={s.head} fixed>
    <View>
      <Text style={s.co}>RAPPAHANNOCK PETROLEUM LLC</Text>
      <Text style={s.coSub}>225 Ritter Rd, Winchester, VA 22602 · (540) 869-5033</Text>
    </View>
    <View>
      <Text style={s.title}>DROPTUBE INSTALLATION</Text>
      <Text style={[s.coSub, { textAlign: 'right' }]}>{sub}</Text>
    </View>
  </View>
</>)
const Pair = ({ label, value, w = 110, flex = 1 }: { label: string; value: string | null | undefined; w?: number; flex?: number }) => (<>
  <Text style={[s.lbl, { width: w, paddingLeft: 8 }]}>{label}</Text>
  <View style={[s.val, { flex }]}><Text style={s.pen}>{value?.trim() || ' '}</Text></View>
</>)
const Result = ({ letter, label, value }: { letter?: string; label: string; value: string }) => (
  <View style={s.row}>
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 8 }}>
      {letter ? <View style={s.dot}><Text style={s.dotTxt}>{letter}</Text></View> : <View style={{ width: 20 }} />}
      <Text style={[s.lbl, { flex: 1, paddingVertical: 2, paddingRight: 6, lineHeight: 1.2 }]}>{label}</Text>
    </View>
    <View style={[s.val, { width: 120, flexShrink: 0 }]}><Text style={s.pen}>{value || ' '}</Text></View>
  </View>
)

export type DroptubePdfPhoto = { slot: string; data: Buffer }

export function DroptubePdfDoc({ r, photos }: { r: DroptubeRow; photos: DroptubePdfPhoto[] }) {
  const sub = [storeLine(r), r.tank_label, fmtDate(r.install_date)].filter(Boolean).join(' · ')
  const foot = (
    <View style={s.foot} fixed>
      <Text>Droptube Installation Procedure (June 2023) · filled out in RP Intelligence{r.status === 'draft' ? ' · DRAFT (not finished)' : ''}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  )
  const opw = opwUsed(r.opw), calc = opwCalc(r.opw)
  const marks = cutMarks(r.dim_a, r.dim_b)
  // Photos in the procedure's order, numbered as the paper numbers them, two to a page.
  const ordered = PHOTO_SLOTS.flatMap((slot, i) => photos.filter(p => p.slot === slot.key).map(p => ({ ...p, n: i + 1, label: slot.label })))
  const pages: (typeof ordered)[] = []
  for (let i = 0; i < ordered.length; i += 2) pages.push(ordered.slice(i, i + 2))

  return (
    <Document title={`Droptube Installation ${sub}`.trim()} author="Rappahannock Petroleum LLC">
      <Page size="LETTER" style={s.page}>
        <Head sub="Measurements results" />

        <View style={[s.row, { borderTopWidth: 0.6, borderTopColor: RULE }]}><Pair label="Store" value={[storeLine(r), r.site_address].filter(Boolean).join(' · ')} /></View>
        <View style={s.row}><Pair label="Tank / product" value={r.tank_label} /><Pair label="Droptube" value={[brandLabel(r.brand), r.model].filter(Boolean).join(' ')} w={70} /></View>
        <View style={s.row}><Pair label="Installed by" value={r.installed_by} /><Pair label="Date" value={fmtDate(r.install_date)} w={70} /></View>

        <Text style={s.band}>DROPTUBE MEASUREMENTS RESULTS</Text>
        <Result letter="A" label="Bottom of tank to sealing surface" value={showIn(r.dim_a)} />
        <Result label="Max gallons of tank" value={showGal(r.total_gallons)} />
        <Result label="93% ullage, gallons (max gallons x .93)" value={showGal(r.ullage_gallons)} />
        <Result letter="B" label="93% ullage, inches (from the tank chart)" value={showIn(r.dim_b)} />
        {marks.valve ? <Result label="Sealing surface to top of overfill valve (A - B)" value={marks.valve} /> : null}
        {marks.length ? <Result label={`Sealing surface to bottom of droptube (A - ${BOTTOM_GAP})`} value={marks.length} /> : null}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }} wrap={false}>
          <PdfDiagram diagram={droptubeTank()} width={178} />
          <PdfDiagram diagram={droptubeLayout()} width={338} />
        </View>

        <View wrap={false}>
          <Text style={s.band}>STEP 5: VERIFICATION, DROPTUBE LAID NEXT TO THE TANK STICK</Text>
          {CHECKS.map(c => (
            <View key={c.key} style={[s.row, { paddingLeft: 8 }]}>
              <View style={s.box}>{r.checks?.[c.key] ? <View style={s.tick} /> : null}</View>
              <Text style={{ flex: 1 }}>{c.label}</Text>
            </View>
          ))}
        </View>

        {opw && (
          <View wrap={false}>
            <Text style={s.band}>OPW 71SO COMPLETE SHUT-OFF LEVEL WORKSHEET</Text>
            {OPW_FIELDS.filter(f => f.unit === 'in').map(f => <Result key={f.key} letter={f.letter} label={f.label} value={showIn(r.opw?.[f.key])} />)}
            <Result letter="X" label={'X = B - D + 1.5"'} value={calc.x === null ? '' : `${calc.x}"`} />
            {OPW_FIELDS.filter(f => f.unit === 'gal').map(f => <Result key={f.key} label={`(${f.letter}) ${f.label}, gallons`} value={showGal(r.opw?.[f.key])} />)}
            <Result label={`Complete shut-off % = X capacity / Y capacity x 100 (${MAX_SHUTOFF_PCT}% or lower)`} value={calc.pct === null ? '' : `${calc.pct}%`} />
            <Text style={{ fontSize: 7, color: MUTED, marginTop: 3, lineHeight: 1.3 }}>{OPW_NOTE}</Text>
          </View>
        )}

        {r.notes?.trim() ? (
          <View style={{ marginTop: 8 }} wrap={false}>
            <Text style={[s.lbl, { color: MUTED, marginBottom: 2 }]}>Notes</Text>
            <Text style={{ lineHeight: 1.3 }}>{r.notes.trim()}</Text>
          </View>
        ) : null}
        {foot}
      </Page>

      {pages.map((group, pi) => (
        <Page key={pi} size="LETTER" style={s.page}>
          <Head sub={`Photos · ${sub}`} />
          {group.map((ph, i) => (
            <View key={i} wrap={false}>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
              <Image src={{ data: ph.data, format: 'jpg' }} style={s.photo} />
              <Text style={s.cap}><Text style={{ fontFamily: 'Helvetica-Bold', color: NAVY }}>{ph.n}  </Text>{ph.label}</Text>
            </View>
          ))}
          {foot}
        </Page>
      ))}
    </Document>
  )
}

/** Pulls the photos out of storage (one that fails to download is skipped) and draws the PDF. */
export async function renderDroptubePdf(admin: SupabaseClient, r: DroptubeRow): Promise<Buffer> {
  const photos: DroptubePdfPhoto[] = []
  for (const slot of PHOTO_SLOTS) for (const ph of photosIn(r, slot.key)) {
    const { data } = await admin.storage.from(DROPTUBE_BUCKET).download(ph.path)
    if (data) photos.push({ slot: ph.slot, data: Buffer.from(await data.arrayBuffer()) })
  }
  return renderToBuffer(<DroptubePdfDoc r={r} photos={photos} />)
}

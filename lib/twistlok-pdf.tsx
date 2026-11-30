/**
 * The Twist-Lok pre-installation survey as one letter page, laid out like PCI's sheet (title, where to send it, the two
 * drawings, DIM / DESCRIPTION / MEASUREMENTS, Sump Information, Contact Information, Signature / Date) in RP navy and gold.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { Document, Page, Text, View, Image, StyleSheet, Font, renderToBuffer } from '@react-pdf/renderer'
import { type TwistlokRow, DIMS, SUMP_TYPES, PCI, showIn, storeLine, fmtDate } from '@/lib/twistlok'
import { twistlokSection, twistlokPlan } from '@/lib/form-diagram'
import { PdfDiagram } from '@/lib/form-diagram-pdf'

export async function loadTwistlok(admin: SupabaseClient, id: string, companyId: string): Promise<TwistlokRow | null> {
  const { data } = await admin.from('twistlok_surveys').select('*').eq('id', id).eq('company_id', companyId).maybeSingle()
  return (data as TwistlokRow | null) ?? null
}

Font.registerHyphenationCallback(word => [word])

const NAVY = '#14305a', GOLD = '#b07c0c', INK = '#152237', RULE = '#c3cad6', TINT = '#f3f6fb', PEN = '#0b2f8a', MUTED = '#5b6677'
const s = StyleSheet.create({
  page: { paddingTop: 30, paddingBottom: 46, paddingHorizontal: 40, fontSize: 9, fontFamily: 'Helvetica', color: INK },
  top: { height: 7, backgroundColor: NAVY, borderBottomWidth: 2.5, borderBottomColor: GOLD, marginBottom: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 10 },
  co: { fontFamily: 'Helvetica-Bold', fontSize: 12, color: NAVY, letterSpacing: 0.6 },
  coSub: { fontSize: 7.5, color: MUTED, marginTop: 2 },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 15, color: NAVY, textAlign: 'right', lineHeight: 1.15 },
  send: { flexDirection: 'row', borderTopWidth: 0.8, borderBottomWidth: 0.8, borderColor: RULE, paddingVertical: 6, marginBottom: 8 },
  sendTxt: { fontFamily: 'Helvetica-Bold', fontSize: 8.5, lineHeight: 1.3 },
  band: { flexDirection: 'row', backgroundColor: NAVY, color: '#fff', paddingVertical: 4, paddingHorizontal: 8, fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 0.5, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.6, borderBottomColor: RULE, minHeight: 17.5 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  dotTxt: { color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 8.5 },
  lbl: { fontSize: 8, color: INK, textTransform: 'uppercase' },
  val: { flex: 1, backgroundColor: TINT, alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 6 },
  fix: { backgroundColor: TINT, alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 6, flexShrink: 0 },
  pen: { fontFamily: 'Helvetica-Bold', color: PEN, fontSize: 10 },
  box: { width: 10, height: 10, borderWidth: 0.9, borderColor: INK, marginRight: 4, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 6, height: 6, backgroundColor: PEN },
  sig: { height: 30, width: 150, objectFit: 'contain' },
  foot: { position: 'absolute', bottom: 16, left: 40, right: 40, borderTopWidth: 0.8, borderTopColor: RULE, paddingTop: 5, fontSize: 7, color: MUTED, textAlign: 'center', lineHeight: 1.35 },
})

const Field = ({ label, value, w = 150 }: { label: string; value: string | null | undefined; w?: number }) => (
  <View style={s.row}>
    <Text style={[s.lbl, { width: w, paddingLeft: 8 }]}>{label}</Text>
    <View style={s.val}><Text style={s.pen}>{value?.trim() || ' '}</Text></View>
  </View>
)

export function TwistlokPdfDoc({ r }: { r: TwistlokRow }) {
  return (
    <Document title={`Twist-Lok Retrofit Kit Pre-Installation Survey ${storeLine(r)}`.trim()} author="Rappahannock Petroleum LLC">
      <Page size="LETTER" style={s.page}>
        <View style={s.top} />
        <View style={s.head}>
          <View>
            <Text style={s.co}>RAPPAHANNOCK PETROLEUM LLC</Text>
            <Text style={s.coSub}>225 Ritter Rd, Winchester, VA 22602 · (540) 869-5033</Text>
          </View>
          <View>
            <Text style={s.title}>TWIST-LOK RETROFIT KIT</Text>
            <Text style={s.title}>PRE-INSTALLATION SURVEY</Text>
          </View>
        </View>

        <View style={s.send}>
          <Text style={[s.sendTxt, { flex: 1 }]}>FAX COMPLETED SURVEY ALONG{'\n'}WITH PURCHASE ORDER TO:</Text>
          <Text style={[s.sendTxt, { flex: 1 }]}>{PCI.name.toUpperCase()}{'\n'}FAX: {PCI.fax}</Text>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <PdfDiagram diagram={twistlokSection()} width={262} />
          <PdfDiagram diagram={twistlokPlan()} width={205} />
        </View>

        <View style={s.band}>
          <Text style={{ width: 44 }}>DIM</Text>
          <Text style={{ flex: 1 }}>DESCRIPTION</Text>
          <Text style={{ width: 150 }}>MEASUREMENTS</Text>
        </View>
        {DIMS.map(d => (
          <View key={d.key} style={s.row}>
            <View style={{ width: 44, paddingLeft: 8 }}><View style={s.dot}><Text style={s.dotTxt}>{d.letter}</Text></View></View>
            <Text style={[s.lbl, { flex: 1 }]}>{d.label}</Text>
            <View style={[s.fix, { width: 150 }]}><Text style={s.pen}>{showIn(r[d.key]) || ' '}</Text></View>
          </View>
        ))}

        <View style={s.band}><Text>SUMP INFORMATION</Text></View>
        <Field label="Survey by (print name)" value={r.survey_by} />
        <Field label="Store name and no." value={[storeLine(r), r.site_address].filter(Boolean).join(' · ')} />
        <Field label="Sump identification" value={r.sump_id} />
        <View style={s.row}>
          <Text style={[s.lbl, { width: 150, paddingLeft: 8 }]}>Sump type (check one)</Text>
          <View style={[s.val, { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' }]}>
            {SUMP_TYPES.map(t => (
              <View key={t.value} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 28 }}>
                <View style={s.box}>{r.sump_type === t.value ? <View style={s.tick} /> : null}</View>
                <Text style={s.lbl}>{t.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.band}><Text>CONTACT INFORMATION</Text></View>
        <Field label="Name" value={r.contact_name} w={70} />
        <Field label="Address" value={r.contact_address} w={70} />
        <View style={s.row}>
          <Text style={[s.lbl, { width: 70, paddingLeft: 8 }]}>City</Text>
          <View style={s.val}><Text style={s.pen}>{r.contact_city?.trim() || ' '}</Text></View>
          <Text style={[s.lbl, { width: 44, paddingLeft: 8 }]}>State</Text>
          <View style={[s.fix, { width: 60 }]}><Text style={s.pen}>{r.contact_state?.trim() || ' '}</Text></View>
          <Text style={[s.lbl, { width: 60, paddingLeft: 8 }]}>Zip code</Text>
          <View style={[s.fix, { width: 80 }]}><Text style={s.pen}>{r.contact_zip?.trim() || ' '}</Text></View>
        </View>
        <Field label="Phone" value={r.contact_phone} w={70} />
        <Field label="Email" value={r.contact_email} w={70} />

        {r.notes?.trim() ? (
          <View style={{ marginTop: 6 }} wrap={false}>
            <Text style={[s.lbl, { color: MUTED, marginBottom: 2 }]}>Notes</Text>
            <Text style={{ fontSize: 9, lineHeight: 1.3 }}>{r.notes.trim()}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', marginTop: 10, borderWidth: 0.9, borderColor: NAVY, minHeight: 38 }} wrap={false}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderRightWidth: 0.9, borderRightColor: NAVY }}>
            <Text style={[s.lbl, { marginRight: 8 }]}>Signature</Text>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
            {r.signature ? <Image src={r.signature} style={s.sig} /> : null}
          </View>
          <View style={{ width: 170, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
            <Text style={[s.lbl, { marginRight: 8 }]}>Date</Text>
            <Text style={s.pen}>{fmtDate(r.survey_date) || ' '}</Text>
          </View>
        </View>

        <Text style={s.foot} fixed>
          {PCI.name} · {PCI.address} · Ph. {PCI.phone} · Fax {PCI.fax} · {PCI.web}{'\n'}
          Survey sheet PCI REV 02-19 · filled out in RP Intelligence{r.status === 'draft' ? ' · DRAFT (not finished)' : ''}
        </Text>
      </Page>
    </Document>
  )
}

export async function renderTwistlokPdf(r: TwistlokRow): Promise<Buffer> {
  return renderToBuffer(<TwistlokPdfDoc r={r} />)
}

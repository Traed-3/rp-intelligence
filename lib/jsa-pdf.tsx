/**
 * The JSA as a letter PDF, in the order of Tony Baker's paper sheets: the # / Task / Hazard / Control table for each
 * sheet picked, Required PPE and Required Training, Chemicals, then the sign-in table under "I have reviewed and
 * understand the above Job Safety Analysis Plan". A draft prints with blank sign-in lines, so it also works on paper.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { Document, Page, Text, View, Image, StyleSheet, Font, renderToBuffer } from '@react-pdf/renderer'
import { type JsaRow, ACK, sheetsOf, requiredPpe, requiredTraining, chemicalsFor, storeLine, fmtDate, fmtStamp } from '@/lib/jsa'

export async function loadJsa(admin: SupabaseClient, id: string, companyId: string): Promise<JsaRow | null> {
  const { data } = await admin.from('jsa_forms').select('*').eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!data) return null
  const r = data as JsaRow
  return { ...r, templates: r.templates ?? [], sheets: r.sheets ?? [], extra: r.extra ?? [], crew: r.crew ?? [] }
}

Font.registerHyphenationCallback(word => [word])

const NAVY = '#14305a', GOLD = '#b07c0c', INK = '#152237', RULE = '#c3cad6', TINT = '#f3f6fb', PEN = '#0b2f8a', MUTED = '#5b6677'
const W = { n: 22, task: 140, haz: 170 }
const s = StyleSheet.create({
  page: { paddingTop: 30, paddingBottom: 46, paddingHorizontal: 36, fontSize: 8.5, fontFamily: 'Helvetica', color: INK },
  top: { height: 7, backgroundColor: NAVY, borderBottomWidth: 2.5, borderBottomColor: GOLD, marginBottom: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 10 },
  co: { fontFamily: 'Helvetica-Bold', fontSize: 12, color: NAVY, letterSpacing: 0.6 },
  coSub: { fontSize: 7.5, color: MUTED, marginTop: 2 },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 17, color: NAVY, textAlign: 'right' },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.6, borderBottomColor: RULE, minHeight: 17 },
  lbl: { fontSize: 7.5, color: INK, textTransform: 'uppercase' },
  val: { flex: 1, backgroundColor: TINT, alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 2 },
  pen: { fontFamily: 'Helvetica-Bold', color: PEN, fontSize: 9.5 },
  band: { flexDirection: 'row', backgroundColor: NAVY, color: '#fff', paddingVertical: 4, paddingHorizontal: 6, fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 0.4, marginTop: 10 },
  sheet: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12, borderBottomWidth: 1.5, borderBottomColor: GOLD, paddingBottom: 3 },
  sheetTitle: { fontFamily: 'Helvetica-Bold', fontSize: 11.5, color: NAVY, flex: 1, paddingRight: 8 },
  sheetRef: { fontSize: 7, color: MUTED },
  th: { flexDirection: 'row', backgroundColor: TINT, borderBottomWidth: 0.8, borderBottomColor: NAVY, paddingVertical: 3, fontFamily: 'Helvetica-Bold', fontSize: 7.5, color: NAVY, textTransform: 'uppercase' },
  tr: { flexDirection: 'row', paddingVertical: 2.5 },
  cell: { paddingHorizontal: 4 },
  bold: { fontFamily: 'Helvetica-Bold' },
  note: { color: MUTED, fontSize: 7.8 },
  li: { flexDirection: 'row', marginBottom: 1.5 },
  sig: { height: 24, width: 150, objectFit: 'contain' },
  foot: { position: 'absolute', bottom: 16, left: 36, right: 36, borderTopWidth: 0.8, borderTopColor: RULE, paddingTop: 5, fontSize: 7, color: MUTED, flexDirection: 'row', justifyContent: 'space-between' },
})

const Field = ({ label, value, w = 78 }: { label: string; value: string | null | undefined; w?: number }) => (
  <View style={s.row}>
    <Text style={[s.lbl, { width: w, paddingLeft: 6 }]}>{label}</Text>
    <View style={s.val}><Text style={s.pen}>{value?.trim() || ' '}</Text></View>
  </View>
)
const TableHead = () => (
  <View style={s.th} wrap={false} minPresenceAhead={40}>
    <Text style={[s.cell, { width: W.n }]}>#</Text>
    <Text style={[s.cell, { width: W.task }]}>Task</Text>
    <Text style={[s.cell, { width: W.haz }]}>Hazard</Text>
    <Text style={[s.cell, { flex: 1 }]}>Control</Text>
  </View>
)
const Bullets = ({ items }: { items: string[] }) => (
  <View>{items.map((p, i) => <View key={`${p}${i}`} style={s.li}><Text style={{ width: 14 }}>{i + 1}.</Text><Text style={{ flex: 1 }}>{p}</Text></View>)}</View>
)

export function JsaPdfDoc({ r }: { r: JsaRow }) {
  const sheets = sheetsOf(r)
  const ppe = requiredPpe(sheets, r.extra), training = requiredTraining(sheets), chemicals = chemicalsFor(sheets)
  const blanks = Math.max(0, 10 - r.crew.length)
  const store = storeLine(r)
  return (
    <Document title={`Job Safety Analysis ${store} ${fmtDate(r.jsa_date)}`.replace(/\s+/g, ' ').trim()} author="Rappahannock Petroleum LLC">
      <Page size="LETTER" style={s.page}>
        <View style={s.top} fixed />
        <View style={s.head}>
          <View>
            <Text style={s.co}>RAPPAHANNOCK PETROLEUM LLC</Text>
            <Text style={s.coSub}>225 Ritter Rd, Winchester, VA 22602 · (540) 869-5033</Text>
          </View>
          <Text style={s.title}>JOB SAFETY ANALYSIS</Text>
        </View>

        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1.5 }}><Field label="Site" value={store} /></View>
          <View style={{ flex: 1 }}><Field label="Date" value={fmtDate(r.jsa_date)} w={44} /></View>
        </View>
        <Field label="Address" value={r.site_address} />
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1.5 }}><Field label="Prepared by" value={r.prepared_by} /></View>
          <View style={{ flex: 1 }}><Field label="Crew" value={r.crew.length ? `${r.crew.length} signed` : ''} w={44} /></View>
        </View>
        <Field label="Today's work" value={[r.work_description?.trim(), sheets.map(x => x.title).join(', ')].filter(Boolean).join(' · ')} />

        {sheets.map(sheet => (
          <View key={sheet.ref}>
            <View style={s.sheet} wrap={false} minPresenceAhead={60}>
              <Text style={s.sheetTitle}>{sheet.title}</Text>
              <Text style={s.sheetRef}>{sheet.division} · Ref. {sheet.ref} · Authored by {sheet.author} · Updated {sheet.updated}</Text>
            </View>
            <TableHead />
            {sheet.tasks.map((t, ti) => t.hazards.map((h, hi) => (
              <View key={`${ti}-${hi}`} wrap={false} style={[s.tr, { borderBottomWidth: hi === t.hazards.length - 1 ? 0.8 : 0.3, borderBottomColor: hi === t.hazards.length - 1 ? RULE : '#e3e7ee' }]}>
                <Text style={[s.cell, s.bold, { width: W.n }]}>{hi === 0 ? ti + 1 : ''}</Text>
                <Text style={[s.cell, { width: W.task }]}>{hi === 0 ? t.task : ''}</Text>
                <View style={[s.cell, { width: W.haz }]}>
                  <Text style={h.hazard === 'No hazard identified' ? s.note : s.bold}>{h.hazard}</Text>
                  {h.notes ? <Text style={s.note}>Notes: {h.notes}</Text> : null}
                </View>
                <View style={[s.cell, { flex: 1 }]}>
                  {h.controls.map((c, ci) => (
                    <View key={ci} style={{ marginBottom: 1 }}>
                      <Text style={c.c === 'No controls necessary' ? s.note : undefined}>{c.c}</Text>
                      {c.notes ? <Text style={s.note}>Notes: {c.notes}</Text> : null}
                    </View>
                  ))}
                </View>
              </View>
            )))}
          </View>
        ))}

        {r.extra.length ? (
          <View>
            <View style={s.sheet} wrap={false} minPresenceAhead={60}>
              <Text style={s.sheetTitle}>Site-specific hazards today</Text>
              <Text style={s.sheetRef}>added on site by {r.prepared_by?.trim() || 'the crew'}</Text>
            </View>
            <TableHead />
            {r.extra.map((e, i) => (
              <View key={i} wrap={false} style={[s.tr, { borderBottomWidth: 0.8, borderBottomColor: RULE }]}>
                <Text style={[s.cell, s.bold, { width: W.n }]}>{i + 1}</Text>
                <Text style={[s.cell, { width: W.task }]}>{e.task}</Text>
                <Text style={[s.cell, s.bold, { width: W.haz }]}>{e.hazard}</Text>
                <Text style={[s.cell, { flex: 1 }]}>{e.control}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View wrap={false}>
          <View style={s.band}><Text style={{ flex: 1 }}>REQUIRED PPE</Text><Text style={{ flex: 1 }}>REQUIRED TRAINING</Text></View>
          <View style={{ flexDirection: 'row', paddingTop: 5, paddingHorizontal: 6 }}>
            <View style={{ flex: 1 }}>{ppe.length ? <Bullets items={ppe} /> : <Text style={s.note}>None listed</Text>}</View>
            <View style={{ flex: 1 }}>{training.length ? <Bullets items={training} /> : <Text style={s.note}>None listed</Text>}</View>
          </View>
        </View>

        {chemicals.length ? (
          <View>
            <View style={s.band} wrap={false} minPresenceAhead={40}><Text style={{ width: 150 }}>CHEMICALS</Text><Text style={{ flex: 1 }}>CHEMICAL DESCRIPTION</Text></View>
            {chemicals.map(c => (
              <View key={c.name} wrap={false} style={[s.tr, { borderBottomWidth: 0.6, borderBottomColor: RULE }]}>
                <Text style={[s.cell, s.bold, { width: 150 }]}>{c.name}</Text>
                <Text style={[s.cell, { flex: 1 }]}>{c.desc || ' '}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {r.notes?.trim() ? (
          <View wrap={false}>
            <View style={s.band}><Text>NOTES</Text></View>
            <Text style={{ paddingTop: 5, paddingHorizontal: 6, lineHeight: 1.3, fontSize: 9 }}>{r.notes.trim()}</Text>
          </View>
        ) : null}

        <View wrap={false} style={{ marginTop: 14 }}>
          <Text style={[s.bold, { fontSize: 11, color: NAVY, marginBottom: 5 }]}>{ACK}</Text>
          <View style={[s.th, { borderTopWidth: 0.8, borderTopColor: NAVY }]}>
            <Text style={[s.cell, { width: 170 }]}>Name</Text>
            <Text style={[s.cell, { flex: 1 }]}>Signature</Text>
            <Text style={[s.cell, { width: 110 }]}>Date</Text>
          </View>
          {r.crew.map((c, i) => (
            <View key={i} style={[s.row, { minHeight: 27 }]}>
              <Text style={[s.cell, s.pen, { width: 170 }]}>{c.name}</Text>
              <View style={[s.cell, { flex: 1 }]}>
                {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
                {c.signature ? <Image src={c.signature} style={s.sig} /> : null}
              </View>
              <Text style={[s.cell, { width: 110, color: PEN }]}>{fmtStamp(c.signed_at)}</Text>
            </View>
          ))}
          {Array.from({ length: blanks }, (_, i) => <View key={`b${i}`} style={[s.row, { minHeight: 22 }]} />)}
        </View>

        <View style={s.foot} fixed>
          <Text>Job Safety Analysis · {store || 'site'} · {fmtDate(r.jsa_date)}{r.status === 'draft' ? ' · DRAFT (not finished)' : ''} · RP Intelligence</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}

export async function renderJsaPdf(r: JsaRow): Promise<Buffer> {
  return renderToBuffer(<JsaPdfDoc r={r} />)
}

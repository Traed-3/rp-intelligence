/**
 * The job ticket as a one-page PDF: job / customer / location, work performed, crew and hours, materials, notes,
 * and the tech and manager signature lines. Drawn from the saved row on demand.
 */
import { Document, Page, Text, View, Image, StyleSheet, Font, renderToBuffer } from '@react-pdf/renderer'
import { type JobTicketRow, fmtDate, fmtStamp, crewHours, STATUS_LABEL } from '@/lib/job-tickets'

Font.registerHyphenationCallback(word => [word])

const INK = '#000', PEN = '#0b2f8a', NAVY = '#13294b', GOLD = '#e8a317'
const s = StyleSheet.create({
  page: { paddingTop: 32, paddingBottom: 36, paddingHorizontal: 44, fontSize: 10, fontFamily: 'Helvetica', color: INK, lineHeight: 1.3 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderBottomWidth: 2, borderBottomColor: GOLD, paddingBottom: 6, marginBottom: 10 },
  title: { fontSize: 16, fontFamily: 'Helvetica-Bold', color: NAVY },
  sub: { fontSize: 9, color: '#444' },
  label: { fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#555', textTransform: 'uppercase', marginBottom: 2 },
  pen: { color: PEN, fontFamily: 'Helvetica-Bold' },
  box: { borderWidth: 0.8, borderColor: '#888', padding: 6, marginBottom: 8, minHeight: 22 },
  grid: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  cell: { flex: 1, borderWidth: 0.8, borderColor: '#888', padding: 6 },
  trow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#bbb', paddingVertical: 3 },
  sigRow: { flexDirection: 'row', gap: 14, marginTop: 6 },
  sigCell: { flex: 1, borderWidth: 0.8, borderColor: '#888', padding: 6, minHeight: 86 },
  sig: { height: 44, objectFit: 'contain', marginVertical: 3 },
  foot: { position: 'absolute', bottom: 18, left: 44, right: 44, fontSize: 7, color: '#555', textAlign: 'center' },
})

const Field = ({ label, value }: { label: string; value: string | null | undefined }) => (
  <View style={s.cell}><Text style={s.label}>{label}</Text><Text style={s.pen}>{value || ' '}</Text></View>
)

export function JobTicketPdfDoc({ r }: { r: JobTicketRow }) {
  const crew = r.crew ?? []
  const total = crewHours(r)
  return (
    <Document title={`Job Ticket ${r.job_label ?? ''}`} author="Rappahannock Petroleum LLC">
      <Page size="LETTER" style={s.page}>
        <View style={s.head}>
          <View><Text style={s.title}>JOB TICKET</Text><Text style={s.sub}>Rappahannock Petroleum LLC</Text></View>
          <Text style={s.sub}>{STATUS_LABEL[r.status]}</Text>
        </View>

        <View style={s.grid}>
          <Field label="Date" value={fmtDate(r.ticket_date)} />
          <Field label="Job / site" value={r.job_label} />
          <Field label="Customer" value={r.customer} />
        </View>
        <View style={s.grid}><Field label="Work order #" value={r.work_order_number} /><View style={{ flex: 2 }}><Field label="Location" value={r.location} /></View></View>

        <Text style={s.label}>Work performed</Text>
        <View style={[s.box, { minHeight: 90 }]}><Text style={s.pen}>{r.work_performed || ' '}</Text></View>

        <Text style={s.label}>Crew and hours</Text>
        <View style={s.box}>
          {crew.length ? crew.map((c, i) => (
            <View key={i} style={s.trow}><Text style={[s.pen, { flex: 1 }]}>{c.name}</Text><Text style={s.pen}>{c.hours != null ? `${c.hours} hrs` : ''}</Text></View>
          )) : <Text> </Text>}
          {total > 0 && <View style={[s.trow, { borderBottomWidth: 0 }]}><Text style={{ flex: 1, fontFamily: 'Helvetica-Bold' }}>Total man-hours</Text><Text style={{ fontFamily: 'Helvetica-Bold' }}>{total}</Text></View>}
        </View>

        <Text style={s.label}>Materials used</Text>
        <View style={s.box}><Text style={s.pen}>{r.materials || ' '}</Text></View>

        {r.notes ? (<><Text style={s.label}>Notes</Text><View style={s.box}><Text style={s.pen}>{r.notes}</Text></View></>) : null}

        <View style={s.sigRow} wrap={false}>
          <View style={s.sigCell}>
            <Text style={s.label}>Tech signature</Text>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
            {r.tech_signature ? <Image src={r.tech_signature} style={s.sig} /> : <View style={{ height: 50 }} />}
            <Text style={s.pen}>{r.tech_name ?? ' '}</Text>
            <Text style={s.sub}>{fmtStamp(r.tech_signed_at)}</Text>
          </View>
          <View style={s.sigCell}>
            <Text style={s.label}>Manager signature</Text>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
            {r.manager_signature ? <Image src={r.manager_signature} style={s.sig} /> : <View style={{ height: 50 }} />}
            <Text style={s.pen}>{[r.manager_name, r.manager_title].filter(Boolean).join(', ') || ' '}</Text>
            <Text style={s.sub}>{fmtStamp(r.manager_signed_at)}</Text>
          </View>
        </View>

        <Text style={s.foot} fixed>Rappahannock Petroleum LLC · filled out in RP Intelligence{r.status === 'signed' ? '' : ' · NOT SIGNED BY MANAGER'}</Text>
      </Page>
    </Document>
  )
}

export async function renderJobTicketPdf(r: JobTicketRow): Promise<Buffer> {
  return renderToBuffer(<JobTicketPdfDoc r={r} />)
}

/**
 * The training certificate (lib/training-certificate.ts): one landscape page in the company logo's own colors (black
 * and silver), the person's name, the course, what they did, their signature from the sign-off, the date, and the
 * evaluator's signature where the course has a hands-on evaluation. Drawn from the record every time; nothing is stored.
 * No company officer's signature is printed: the only signatures are the ones actually given in the app.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Document, Page, Text, View, Image, StyleSheet, Font, renderToBuffer } from '@react-pdf/renderer'
import { IS_DEMO } from '@/lib/demo'
import { trainingDate } from '@/lib/training'
import { type CertRecord, type CertVideo, certificateLines, certificateNumber, certName, completedAt } from '@/lib/training-certificate'

Font.registerHyphenationCallback(word => [word])

const COMPANY = IS_DEMO ? 'Summit Petroleum Services (Demo)' : 'Rappahannock Petroleum LLC'
const ADDRESS = IS_DEMO ? 'Demo data only' : '225 Ritter Rd, Winchester, VA 22602 · (540) 869-5033'

let LOGO: Buffer | null = null
function logo(): Buffer | null {
  if (IS_DEMO) return null
  if (LOGO) return LOGO
  for (const p of [join(process.cwd(), 'public', 'rp-logo-llc-flat.png'), join(process.cwd(), '..', 'public', 'rp-logo-llc-flat.png')]) {
    try { LOGO = readFileSync(p); return LOGO } catch { /* try next */ }
  }
  return null
}

// The logo's colors: near-black and its silver gray.
const INK = '#141414', SILVER = '#c7c8c8', STEEL = '#8e9092', MUTED = '#5f6163'
const s = StyleSheet.create({
  page: { padding: 22, fontFamily: 'Helvetica', color: INK },
  outer: { flexGrow: 1, borderWidth: 2.5, borderColor: INK, padding: 5 },
  inner: { flexGrow: 1, borderWidth: 0.8, borderColor: STEEL, paddingTop: 30, paddingBottom: 14, paddingHorizontal: 48, alignItems: 'center' },
  corner: { position: 'absolute', width: 18, height: 18, borderColor: SILVER },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 30, letterSpacing: 3.5, marginTop: 18 },
  bar: { width: 150, height: 2.5, backgroundColor: SILVER, marginTop: 9 },
  kicker: { fontSize: 9, letterSpacing: 2.2, color: MUTED, marginTop: 8 },
  lead: { fontSize: 12.5, color: MUTED, marginTop: 20 },
  nameBox: { width: 440, borderBottomWidth: 1, borderBottomColor: SILVER, paddingBottom: 4, marginTop: 7 },
  name: { fontFamily: 'Helvetica-Bold', fontSize: 34, textAlign: 'center' },
  course: { fontFamily: 'Helvetica-Bold', fontSize: 21, textAlign: 'center', marginTop: 5 },
  lines: { marginTop: 16, alignSelf: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', marginTop: 5 },
  dot: { width: 4.5, height: 4.5, borderRadius: 2.25, backgroundColor: STEEL, marginRight: 7 },
  lineText: { fontSize: 11, color: '#2b2d2f' },
  sigRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', width: '100%', marginTop: 'auto' },
  sigCol: { width: 190, alignItems: 'center' },
  sigImg: { height: 38, width: 180, objectFit: 'contain' },
  sigRule: { width: '100%', borderTopWidth: 0.8, borderTopColor: INK, marginTop: 2, paddingTop: 3, alignItems: 'center' },
  sigName: { fontFamily: 'Helvetica-Bold', fontSize: 9.5 },
  sigLabel: { fontSize: 8, color: MUTED, marginTop: 1 },
  big: { fontFamily: 'Helvetica-Bold', fontSize: 13, marginBottom: 2 },
  foot: { fontSize: 7, color: STEEL, marginTop: 12, textAlign: 'center' },
})

const Corner = ({ at }: { at: 'tl' | 'tr' | 'bl' | 'br' }) => (
  <View style={[s.corner, {
    ...(at[0] === 't' ? { top: 6, borderTopWidth: 2.5 } : { bottom: 6, borderBottomWidth: 2.5 }),
    ...(at[1] === 'l' ? { left: 6, borderLeftWidth: 2.5 } : { right: 6, borderRightWidth: 2.5 }),
  }]} />
)

const isPng = (v: string | null | undefined): v is string => !!v && v.startsWith('data:image/png;base64,')

export type CertInput = { r: CertRecord; v: CertVideo; checkpointCount: number; quizPass?: number | null }

export function TrainingCertificateDoc({ r, v, checkpointCount, quizPass }: CertInput) {
  const name = certName(r)
  const done = trainingDate(completedAt(r, v))
  const lines = certificateLines(r, v, checkpointCount, quizPass)
  const img = logo()
  return (
    <Document title={`${name} - ${v.title} - Training Certificate`} author={COMPANY} subject="Training certificate">
      <Page size="LETTER" orientation="landscape" style={s.page}>
        <View style={s.outer}>
          <View style={s.inner}>
            <Corner at="tl" /><Corner at="tr" /><Corner at="bl" /><Corner at="br" />
            {img ? <Image src={{ data: img, format: 'png' }} style={{ width: 270, height: 86.4 }} /> : <Text style={[s.big, { fontSize: 16 }]}>{COMPANY.toUpperCase()}</Text>}
            <Text style={s.title}>CERTIFICATE OF COMPLETION</Text>
            <View style={s.bar} />
            <Text style={s.kicker}>{`${COMPANY.toUpperCase()}  ·  COMPANY TRAINING`}</Text>

            <Text style={s.lead}>This certifies that</Text>
            <View style={s.nameBox}><Text style={s.name}>{name}</Text></View>
            <Text style={s.lead}>has successfully completed</Text>
            <Text style={s.course}>{v.title}</Text>

            <View style={s.lines}>
              {lines.map((l, i) => (
                <View key={i} style={s.line}><View style={s.dot} /><Text style={s.lineText}>{l}</Text></View>
              ))}
            </View>

            <View style={s.sigRow}>
              <View style={s.sigCol}>
                {isPng(r.signature) ? <Image src={r.signature} style={s.sigImg} /> : <View style={{ height: 38 }} />}
                <View style={s.sigRule}><Text style={s.sigName}>{name}</Text><Text style={s.sigLabel}>Employee</Text></View>
              </View>
              <View style={s.sigCol}>
                <Text style={s.big}>{done}</Text>
                <View style={s.sigRule}><Text style={s.sigName}>Date completed</Text><Text style={s.sigLabel}>{`Course version ${v.version}`}</Text></View>
              </View>
              <View style={s.sigCol}>
                {v.hasPractical && r.practical_at ? (<>
                  {isPng(r.practical_signature) ? <Image src={r.practical_signature} style={s.sigImg} /> : <View style={{ height: 38 }} />}
                  <View style={s.sigRule}><Text style={s.sigName}>{r.practical_by_name ?? ' '}</Text><Text style={s.sigLabel}>Hands-on evaluator</Text></View>
                </>) : (<>
                  <Text style={[s.big, { fontSize: 10.5 }]}>{v.video.length} video{checkpointCount ? ` · ${checkpointCount} questions` : ''}</Text>
                  <View style={s.sigRule}><Text style={s.sigName}>Training record</Text><Text style={s.sigLabel}>Watched, answered and signed in RP Intelligence</Text></View>
                </>)}
              </View>
            </View>

            <Text style={s.foot}>{`Certificate No. ${certificateNumber(r)}  ·  ${COMPANY}  ·  ${ADDRESS}`}</Text>
          </View>
        </View>
      </Page>
    </Document>
  )
}

export function renderTrainingCertificate(input: CertInput): Promise<Buffer> {
  return renderToBuffer(<TrainingCertificateDoc {...input} />)
}

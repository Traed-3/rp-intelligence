/**
 * The finished containment test as the state's own form: same title, same sections, same row labels and column counts
 * as the agency PDF, with the tech's entries typed in and checkboxes ticked.
 *   MD → MDE Catchment Basin and Containment Sump Test Report (3 items per page; certification + comments at the end)
 *   every other state → the RPS "Hydro Testing Report Form" (Trae's own sheet, landscape, 6 buckets/sumps per page)
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { Document, Page, Text, View, Image, StyleSheet, renderToBuffer } from '@react-pdf/renderer'
import { type TestRow, type ItemRow, type ItemKind, isBucket, itemTitle, RPS_COMPANY, CERT_TYPES } from '@/lib/containment-test'
import { RPS_HYDRO_LOGO } from '@/lib/rps-hydro-logo'

export type TestBundle = { test: TestRow; items: ItemRow[] }

export async function loadTestBundle(admin: SupabaseClient, id: string, companyId: string): Promise<TestBundle | null> {
  const { data: test } = await admin.from('con_containment_tests').select('*').eq('id', id).eq('company_id', companyId).maybeSingle()
  if (!test) return null
  const { data: items } = await admin.from('con_containment_test_items').select('*').eq('test_id', id).order('sort_order')
  return { test: test as TestRow, items: (items ?? []) as ItemRow[] }
}

const INK = '#000', SHADE = '#d9d9d9', LIGHT = '#efefef'
const s = StyleSheet.create({
  page: { paddingTop: 22, paddingBottom: 26, paddingHorizontal: 22, fontSize: 7.5, fontFamily: 'Helvetica', color: INK },
  title: { fontSize: 13, fontFamily: 'Helvetica-Bold', textAlign: 'center' },
  sub: { fontSize: 10, fontFamily: 'Helvetica-Bold', textAlign: 'center' },
  row: { flexDirection: 'row' },
  cell: { borderWidth: 0.6, borderColor: INK, paddingVertical: 2, paddingHorizontal: 3, marginLeft: -0.6, marginTop: -0.6 },
  lbl: { fontSize: 6.5, color: '#222' },
  val: { fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#0b2f8a' },
  sec: { backgroundColor: SHADE, fontFamily: 'Helvetica-Bold', fontSize: 9, paddingVertical: 2, paddingHorizontal: 4, borderWidth: 0.6, borderColor: INK, marginTop: 4 },
  note: { fontSize: 6.8, lineHeight: 1.25 },
  box: { width: 7, height: 7, borderWidth: 0.7, borderColor: INK, marginRight: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 4.2, height: 4.2, backgroundColor: '#0b2f8a' },
  foot: { position: 'absolute', bottom: 10, left: 22, right: 22, flexDirection: 'row', justifyContent: 'space-between', fontSize: 6.5, color: '#444' },
  sig: { height: 22, objectFit: 'contain' },
})

/* ---------- small building blocks ---------- */
const V = ({ children }: { children?: ReactNode }) => <Text style={s.val}>{children ?? ' '}</Text>
const Box = ({ on, label, mr = 6 }: { on: boolean; label: string; mr?: number }) => (
  <View style={[s.row, { alignItems: 'flex-start', marginRight: mr, marginBottom: 1 }]}><View style={[s.box, { marginTop: 0.5 }]}>{on ? <View style={s.tick} /> : null}</View><Text style={label.length > 40 ? { flex: 1 } : undefined}>{label}</Text></View>
)
function Field({ label, value, w, flex }: { label: string; value?: string | null; w?: number; flex?: number }) {
  return <View style={[s.cell, w ? { width: w } : { flex: flex ?? 1 }]}><Text style={s.lbl}>{label}</Text><V>{value || ' '}</V></View>
}
const FieldRow = ({ children }: { children: ReactNode }) => <View style={[s.row, { marginLeft: 0.6 }]}>{children}</View>
const fmtDate = (d: string | null | undefined) => { if (!d) return ''; const [y, m, dd] = d.split('-'); return y && m && dd ? `${m}/${dd}/${y}` : d }
const withUnit = (v: string | null | undefined) => (v ?? '').trim()
const cityLine = (t: TestRow) => [t.city, [t.state, t.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
const chunk = <T,>(arr: T[], n: number): T[][] => { const out: T[][] = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out.length ? out : [[]] }

/** A form grid: a label column then N equal item columns, each row a label + a renderer per item (blank columns past the last item). */
type GridRow = { label: string; render?: (i: ItemRow) => ReactNode; fixed?: string; shade?: boolean; minH?: number; span?: ReactNode }
function Grid({ rows, items, cols, labelW = 118 }: { rows: GridRow[]; items: ItemRow[]; cols: number; labelW?: number }) {
  const slots: (ItemRow | null)[] = Array.from({ length: cols }, (_, k) => items[k] ?? null)
  return (
    <View style={{ marginLeft: 0.6, marginTop: 0.6 }}>
      {rows.map((r, ri) => (
        <View key={ri} style={s.row} wrap={false}>
          <View style={[s.cell, { width: labelW, minHeight: r.minH ?? 13, backgroundColor: r.shade ? LIGHT : undefined, justifyContent: 'center' }]}><Text style={{ fontSize: 6.8, fontFamily: r.shade ? 'Helvetica-Bold' : 'Helvetica' }}>{r.label}</Text></View>
          {r.span ? <View style={[s.cell, { flex: 1, minHeight: r.minH ?? 13, backgroundColor: r.shade ? LIGHT : undefined, justifyContent: 'center' }]}>{r.span}</View>
            : slots.map((it, k) => (
              <View key={k} style={[s.cell, { flex: 1, minHeight: r.minH ?? 13, justifyContent: 'center' }]}>
                {r.fixed ? <Text style={{ fontSize: 7 }}>{r.fixed}</Text> : it && r.render ? r.render(it) : <Text> </Text>}
              </View>
            ))}
        </View>
      ))}
    </View>
  )
}
const PF = (i: ItemRow, P = 'Pass', F = 'Fail') => <View style={s.row}><Box on={i.result === 'pass'} label={P} /><Box on={i.result === 'fail'} label={F} /></View>
const Txt = (v: string | null | undefined) => <V>{v || ' '}</V>
function SigBlock({ t, w = 160 }: { t: TestRow; w?: number }) {
  // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop
  return t.signature ? <Image src={t.signature} style={[s.sig, { width: w }]} /> : <Text> </Text>
}

/* ---------- MARYLAND (MDE) ---------- */
const MD_KINDS: { k: ItemKind; label: string }[] = [
  { k: 'spill_bucket', label: 'Spill Bucket' }, { k: 'stage1_bucket', label: 'Stage I Bucket' }, { k: 'udc', label: 'Dispenser Sump' },
  { k: 'stp', label: 'STP Sump' }, { k: 'tank_top', label: 'Tank Top Sump' }, { k: 'transition', label: 'Transition Sump' }, { k: 'vent_riser', label: 'Vent Riser Sump' }, { k: 'other', label: 'Other (Describe):' },
]
function MdPage({ t, items, page, pages, last }: { t: TestRow; items: ItemRow[]; page: number; pages: number; last: boolean }) {
  const rows: GridRow[] = [
    { label: 'Product:', render: i => Txt(i.product ? `${itemTitle(i)} · ${i.product}` : itemTitle(i)) },
    { label: 'Testing:', minH: 96, render: i => (
      <View><Text style={{ fontSize: 6.5, marginBottom: 1 }}>√ Check One</Text>
        {MD_KINDS.map(o => <View key={o.k}><Box on={i.kind === o.k} label={o.label} />{o.k === 'udc' ? <Text style={{ marginLeft: 9, fontSize: 7 }}>#{i.kind === 'udc' ? <Text style={s.val}> {i.label}</Text> : '______'}</Text> : null}{o.k === 'other' && i.kind === 'other' ? <Text style={[s.val, { marginLeft: 9 }]}>{i.kind_other || i.label}</Text> : null}</View>)}
      </View>) },
    { label: 'Construction:', minH: 50, render: i => (<View><Box on={i.construction === 'sw'} label="Single-walled" /><Box on={i.construction === 'dw'} label="Double-walled (vacuum test method must be performed in accordance with manufacturer or PEI/RP1200)" /></View>) },
    { label: 'Start Level:', render: i => Txt(withUnit(i.start_reading)) },
    { label: 'Start Time:', render: i => Txt(i.start_time) },
    { label: 'End Level:', render: i => Txt(withUnit(i.end_reading)) },
    { label: 'End Time:', render: i => Txt(i.end_time) },
    { label: 'Level Change:', render: i => Txt(i.level_change) },
    { label: 'Test Results:', render: i => PF(i) },
    { label: 'Test Failure:', render: i => <View style={s.row}><Box on={!!i.failure_reported_at} label="Reported to MDE" /><Text style={s.val}>{i.failure_reported_at ?? ''}</Text></View> },
  ]
  return (
    <Page size="LETTER" style={s.page}>
      <Text style={[s.title, { marginBottom: 6 }]}>Maryland Catchment Basin and Containment Sump Test Report</Text>
      {page === 1 && (<>
        <FieldRow><Field label="MDE Facility I.D. #:" value={t.facility_id} flex={1} /><Field label="UST Owner:" value={t.owner_name} flex={1} /></FieldRow>
        <FieldRow><Field label="Facility Name:" value={t.facility_name || t.site_number} /><Field label="Owner Address:" value={t.owner_address} /></FieldRow>
        <FieldRow><Field label="Facility Address:" value={t.address} /><Field label="City / State / Zip:" value={[t.owner_city, t.owner_state, t.owner_zip].filter(Boolean).join(', ')} /></FieldRow>
        <FieldRow><Field label="City / State / Zip:" value={cityLine(t)} /><Field label="Owner Telephone Number:" value={t.owner_phone} /></FieldRow>
        <FieldRow><Field label="Testing Company:" value={RPS_COMPANY.name} /><Field label="Company Telephone Number:" value={RPS_COMPANY.phone} /></FieldRow>
        <View style={{ height: 6 }} />
        <FieldRow><Field label="Test Date:" value={fmtDate(t.test_date)} /><Field label="Weather Condition:" value={t.weather} /><Field label="Temperature:" value={t.temperature} /></FieldRow>
        <View style={{ height: 6 }} />
      </>)}
      {page > 1 && <FieldRow><Field label="MDE Facility I.D. #:" value={t.facility_id} /><Field label="Facility Name:" value={t.facility_name || t.site_number} /><Field label="Test Date:" value={fmtDate(t.test_date)} /></FieldRow>}
      <Grid rows={rows} items={items} cols={3} labelW={80} />
      <Text style={[s.note, { fontFamily: 'Helvetica-Bold', marginTop: 4 }]}>- Hydrostatic and vacuum test failures must be reported to MDE immediately and within 2 hours of the test.</Text>
      <Text style={[s.note, { fontFamily: 'Helvetica-Bold' }]}>- A liquid level drop of 1/8 inch or greater in 1 hour is considered a test failure.</Text>
      {last && (
        <View style={{ marginTop: 8 }}>
          <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 8, marginBottom: 2 }}>Tester Certification (check one):</Text>
          {CERT_TYPES.MD.map(c => <View key={c.value} style={[s.row, { alignItems: 'center' }]}><Box on={(t.tester_cert_type ?? 'mde_tech') === c.value} label={c.label} />{(t.tester_cert_type ?? 'mde_tech') === c.value ? <Text style={s.val}>{t.tester_cert ?? ''}</Text> : <Text style={{ color: '#666' }}>{c.value === 'precision' ? 'Test Method ______  Certification Expiration Date: ______' : 'MDIC-____-____-__'}</Text>}</View>)}
          <View style={[s.row, { marginTop: 6, alignItems: 'flex-end' }]}>
            <Text>Tester&apos;s Name (print): </Text><Text style={[s.val, { width: 170, borderBottomWidth: 0.6 }]}>{t.tester_name ?? ''}</Text>
            <Text style={{ marginLeft: 12 }}>Tester&apos;s Signature: </Text><View style={{ width: 170, borderBottomWidth: 0.6 }}><SigBlock t={t} w={160} /></View>
          </View>
          <Text style={{ marginTop: 6, fontFamily: 'Helvetica-Bold' }}>Comments:</Text>
          <View style={[s.cell, { marginLeft: 0, marginTop: 1, minHeight: 60 }]}><Text style={s.val}>{commentText(t, items)}</Text></View>
          <Text style={[s.note, { fontFamily: 'Helvetica-Bold', marginTop: 6 }]}>Copy of the test report must be maintained by the owner/operator for a period of 5 years and made available to the Department upon request and during UST inspections.</Text>
        </View>
      )}
      <View style={s.foot} fixed><Text>March 2017</Text><Text>Page {page} of {pages}</Text></View>
    </Page>
  )
}

/* ---------- EVERY STATE BUT MARYLAND: the RPS "Hydro Testing Report Form" ---------- */
const h = StyleSheet.create({
  page: { paddingTop: 14, paddingBottom: 12, paddingHorizontal: 24, fontSize: 8, fontFamily: 'Times-Roman', color: INK },
  b: { fontFamily: 'Times-Bold' },
  c: { borderWidth: 0.7, borderColor: INK, paddingVertical: 2, paddingHorizontal: 3, marginLeft: -0.7, marginTop: -0.7, justifyContent: 'center' },
  v: { fontFamily: 'Helvetica-Bold', fontSize: 8, color: '#0b2f8a' },
})
const HYDRO_COLS = 6, HYDRO_LABEL_W = 156
const HV = ({ children }: { children?: ReactNode }) => <Text style={h.v}>{children ?? ' '}</Text>
/** "Label: value" on one line inside a bordered cell. */
function HC({ label, value, flex = 1, w, bold = true, size = 9.5, minH = 16, children }: { label?: string; value?: string | null; flex?: number; w?: number; bold?: boolean; size?: number; minH?: number; children?: ReactNode }) {
  return (
    <View style={[h.c, w ? { width: w } : { flex }, { minHeight: minH }]}>
      {children ?? <Text style={[bold ? h.b : {}, { fontSize: size }]}>{label}  <Text style={h.v}>{value ?? ''}</Text></Text>}
    </View>
  )
}
const HRow = ({ children }: { children: ReactNode }) => <View style={[s.row, { marginLeft: 0.7 }]}>{children}</View>
const HBox = ({ on, label, bold }: { on: boolean; label: string; bold?: boolean }) => (
  <View style={[s.row, { alignItems: 'center', marginRight: 5 }]}><View style={s.box}>{on ? <View style={s.tick} /> : null}</View><Text style={bold ? h.b : undefined}>{label}</Text></View>
)
const signedDate = (t: TestRow) => (t.signed_at ? fmtDate(new Date(t.signed_at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })) : fmtDate(t.test_date))
const MATERIAL: Record<string, string> = { frp: 'Fiberglass', plastic: 'Poly' }
function hydroId(i: ItemRow): string {
  if (i.kind === 'udc') return [i.label ? `Disp ${i.label}` : 'UDC', i.product].filter(Boolean).join(' ')
  if (i.kind === 'stp' || isBucket(i.kind)) return [i.label, i.product && i.product !== i.label ? i.product : null, i.tank_size].filter(Boolean).join(' ')
  return itemTitle(i)
}
function HydroPage({ t, items, page, pages }: { t: TestRow; items: ItemRow[]; page: number; pages: number }) {
  const slots: (ItemRow | null)[] = Array.from({ length: HYDRO_COLS }, (_, k) => items[k] ?? null)
  const methods = new Set(items.map(i => i.method))
  const reason = t.reason ?? 'routine'
  const rows: { label: string; minH?: number; bold?: boolean; shade?: boolean; size?: number; render: (i: ItemRow | null) => ReactNode }[] = [
    { label: 'DISPENSER#S, PRODUCT, TANK #', bold: true, shade: true, size: 9, minH: 18, render: i => <Text style={[h.b, { fontSize: 9 }]}>ID #.  <Text style={h.v}>{i ? hydroId(i) : ''}</Text></Text> },
    { label: 'SPILL BUCKET/STP/UDC/Other Sump', minH: 24, render: i => (
      <View><View style={s.row}><HBox on={i?.kind === 'stp' || i?.kind === 'tank_top'} label="STP" /><HBox on={i?.kind === 'udc'} label="UDC" /><HBox on={!!i && ['transition', 'vent_riser', 'other'].includes(i.kind)} label="Other" /></View>
        <View style={[s.row, { marginTop: 2 }]}><HBox on={!!i && isBucket(i.kind)} label="Spill Bucket" /></View></View>) },
    { label: 'Containment Sump Material:', render: i => <HV>{i?.material ? MATERIAL[i.material] : ''}</HV> },
    { label: 'Liquid and debris removed from sump?', render: i => <HV>{i?.debris_removed === true ? 'Yes' : i?.debris_removed === false ? 'No' : ''}</HV> },
    { label: 'Visual Inspection (No water ingress, cracks, loose parts or separation of the containment sump.)', minH: 30, render: i => <HV>{i?.visual === 'pass' ? 'Pass' : i?.visual === 'fail' ? 'Fail' : ''}</HV> },
    { label: 'Sump Depth (Inches):', render: i => <HV>{i?.depth}</HV> },
    { label: 'Height from sump bottom to top of highest sump penetration or seam:', minH: 22, render: i => <HV>{i?.penetration_height}</HV> },
    { label: 'Wait time between applying Pressure, vacuum, water and starting test', minH: 22, render: i => <HV>{i?.wait_minutes ? `${i.wait_minutes} minutes` : ''}</HV> },
    { label: 'Starting Water Level:', render: i => <HV>{i?.start_reading}</HV> },
    { label: 'Test start time:', render: i => <HV>{i?.start_time}</HV> },
    { label: 'Ending Water Level:', render: i => <HV>{i?.end_reading}</HV> },
    { label: 'Test End Time:', render: i => <HV>{i?.end_time}</HV> },
    { label: 'Water Level Change:', render: i => <HV>{i?.level_change}</HV> },
  ]
  const tail: typeof rows = [
    { label: 'TEST RESULTS', bold: true, size: 9.5, minH: 18, render: i => <View style={[s.row, { justifyContent: 'center' }]}><HBox bold on={i?.result === 'pass'} label="PASS" /><HBox bold on={i?.result === 'fail'} label="FAIL" /></View> },
    { label: 'Were sensors properly replaced and verified as functional after testing?', minH: 24, render: i => <View style={[s.row, { justifyContent: 'center' }]}><HBox on={i?.sensor_restored === 'yes'} label="YES" /><HBox on={i?.sensor_restored === 'no'} label="NO" /><HBox on={i?.sensor_restored === 'na'} label="N/A" /></View> },
  ]
  const grid = (list: typeof rows) => list.map((r, ri) => (
    <HRow key={ri}>
      <View style={[h.c, { width: HYDRO_LABEL_W, minHeight: r.minH ?? 14, backgroundColor: r.shade ? SHADE : undefined }]}><Text style={[r.bold ? h.b : {}, { fontSize: r.size ?? 8.5 }]}>{r.label}</Text></View>
      {slots.map((it, k) => <View key={k} style={[h.c, { flex: 1, minHeight: r.minH ?? 14, alignItems: ri === 0 && list === rows ? 'flex-start' : 'center', backgroundColor: r.shade ? SHADE : undefined }]}>{r.render(it)}</View>)}
    </HRow>
  ))
  return (
    <Page size="LETTER" orientation="landscape" style={h.page}>
      <View style={[s.row, { alignItems: 'center', height: 38, marginBottom: 2 }]}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
        <Image src={RPS_HYDRO_LOGO} style={{ width: 150, height: 37.4 }} />
        <Text style={[h.b, { flex: 1, fontSize: 17, textAlign: 'center', paddingRight: 60 }]}>HYDRO TESTING REPORT FORM</Text>
        {pages > 1 ? <Text style={{ fontSize: 7.5 }}>Page {page} of {pages}</Text> : null}
      </View>
      <View style={{ marginTop: 0.7 }}>
        <HRow><HC w={HYDRO_LABEL_W}><Text style={[h.b, { fontSize: 10.5, textAlign: 'center' }]}>Facility Information</Text></HC><HC label="State Facility ID #" value={t.facility_id} size={10.5} /></HRow>
        <HRow><HC label="Facility Name:" value={t.facility_name || t.site_number} flex={0.9} /><HC label="Facility Address:" value={[t.address, cityLine(t)].filter(Boolean).join(', ')} flex={1.1} /></HRow>
        <HRow><HC label="Facility Contact:" value={t.facility_contact} flex={1.3} /><HC label="Phone:" value={t.contact_phone} /><HC label="Date of Testing:" value={fmtDate(t.test_date)} flex={1.5} /></HRow>
        <HRow><HC label="Testing Contractor Information:" size={10.5} /></HRow>
        <HRow><HC minH={13}><Text style={{ fontSize: 8.5 }}>To the best of my knowledge, the facts stated in this document are accurate and in full compliance with legal requirements.</Text></HC></HRow>
        <HRow>
          <HC flex={1.3} minH={28}><Text style={{ fontSize: 10.5, textAlign: 'center' }}>Company: Rappahannock Petroleum LLC.</Text></HC>
          <HC label="Print Name of Tester:" value={t.tester_name} size={8.5} minH={28} />
          <HC minH={28}><View style={[s.row, { alignItems: 'center' }]}><Text style={[h.b, { fontSize: 8.5 }]}>Tester&apos;s Signature:  </Text><View style={{ width: 96 }}><SigBlock t={t} w={96} /></View></View></HC>
          <HC label="Date:" value={signedDate(t)} size={8.5} minH={28} w={100} />
        </HRow>
        <HRow><HC label="Address: 225 Ritter Road" size={8.5} minH={14} flex={1.2} /><HC label="City: Winchester" size={8.5} minH={14} /><HC label="State: Virginia" size={8.5} minH={14} /><HC label="Zip Code: 22602" size={8.5} minH={14} /><HC label="Phone: (540) 869-5033" size={8.5} minH={14} flex={1.2} /><HC label="Email Address: econstruction.rp@gmail.com" size={8.5} minH={14} flex={2} /></HRow>
        <HRow><HC label="Testing of Sumps and Under-Dispenser Containment (UDC)" size={8.5} minH={14} /></HRow>
        <HRow><HC minH={22}><Text style={[h.b, { fontSize: 8, textAlign: 'center' }]}>If not using one of the test methods listed below, containment sumps being hydrostatically tested must be filled to at least 6 inches above the highest penetration, fitting or joint and allowed to stand at least 15 minutes before beginning the test. The test must last at least one hour. A liquid level change of 1/8” or more indicates a failure.</Text></HC></HRow>
        <HRow>
          <HC w={HYDRO_LABEL_W} minH={15}><Text style={{ fontSize: 9 }}>Test Method Developed By:</Text></HC>
          <HC flex={3} minH={15}><View style={[s.row, { alignItems: 'center', fontSize: 9 }]}><HBox on={t.method_by === 'manufacturer'} label="Manufacturer" /><HBox on={(t.method_by ?? 'industry') === 'industry'} label="Industry Standard" /><HBox on={t.method_by === 'other'} label="Other (Specific Method Here)" /><Text style={h.v}>{t.method_by === 'other' ? t.method_other ?? '' : ''}</Text></View></HC>
          <HC label="Test Equipment Used:" value={t.test_equipment} bold={false} size={9} flex={2} minH={15} />
        </HRow>
        <HRow>
          <HC w={HYDRO_LABEL_W} minH={15}><Text style={{ fontSize: 9 }}>Test Method Used:</Text></HC>
          <HC flex={3} minH={15}><View style={[s.row, { alignItems: 'center', fontSize: 9 }]}><HBox on={methods.has('pressure')} label="Pressure" /><HBox on={methods.has('vacuum')} label="Vacuum" /><HBox on={methods.has('hydrostatic')} label="Hydrostatic" /><HBox on={methods.has('other')} label="Other (Specify:)" /></View></HC>
          <HC label="Equipment Precision:" value={t.equipment_precision} bold={false} size={9} flex={2} minH={15} />
        </HRow>
        <HRow>
          <HC w={HYDRO_LABEL_W} minH={15}><Text style={{ fontSize: 9 }}>Reason for Test:</Text></HC>
          <HC minH={15}><View style={[s.row, { alignItems: 'center', fontSize: 9 }]}><HBox on={reason === 'routine'} label="Required Routine 3-year Test" /><HBox on={reason === 'suspected'} label="Suspected Release" /><HBox on={reason === 'other' || reason === 'install'} label="Other (Specify:)" /><Text style={h.v}>{reason === 'other' || reason === 'install' ? t.reason_other || (reason === 'install' ? 'Installation / repair' : '') : ''}</Text></View></HC>
        </HRow>
      </View>
      <View style={{ marginTop: 5 }}>
        {grid(rows)}
        <HRow><HC minH={14}><Text style={{ fontSize: 8.5 }}>Test Period (Minimum test time: 1 hour). Pass/Fail threshold or criteria: 1/8&quot;. *All liquids and debris must be disposed of properly.</Text></HC></HRow>
        {grid(tail)}
      </View>
      <View wrap={false} style={[h.c, { marginLeft: 0, height: 40, justifyContent: 'flex-start' }]}><Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 9 }}>COMMENTS:  <Text style={h.v}>{commentText(t, items)}</Text></Text></View>
    </Page>
  )
}

/** Comments box text: the overall comments plus any per-item notes ("UDC 3/4: replaced entry boot"). */
function commentText(t: TestRow, items: ItemRow[]): string {
  const lines = [t.comments?.trim(), ...items.filter(i => i.notes?.trim()).map(i => `${itemTitle(i)}: ${i.notes!.trim()}`)].filter(Boolean)
  return lines.join('\n') || ' '
}

export function TestPdfDoc({ test, items }: TestBundle) {
  const title = `${test.site_number ?? ''} containment test ${test.test_date}`
  if (test.state === 'MD') {
    const groups = chunk(items, 3)
    return <Document title={title} author={RPS_COMPANY.name}>{groups.map((g, k) => <MdPage key={k} t={test} items={g} page={k + 1} pages={groups.length} last={k === groups.length - 1} />)}</Document>
  }
  const groups = chunk(items, HYDRO_COLS)
  return <Document title={title} author={RPS_COMPANY.name}>{groups.map((g, k) => <HydroPage key={k} t={test} items={g} page={k + 1} pages={groups.length} />)}</Document>
}

export async function renderTestPdf(bundle: TestBundle): Promise<Buffer> {
  return renderToBuffer(<TestPdfDoc {...bundle} />)
}
export function testPdfFileName(t: TestRow): string {
  const kind = t.state === 'MD' ? 'MD Containment Test' : 'Hydro Test Report'
  return `${(t.site_number ?? 'site').replace(/[^A-Za-z0-9-]+/g, '')} ${kind} ${t.test_date}.pdf`
}

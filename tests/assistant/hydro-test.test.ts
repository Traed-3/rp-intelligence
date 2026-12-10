import { describe, it, expect, beforeEach, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { FakeDb } from '../rpmail/fakes'
import { runTool } from '@/lib/assistant/registry'
import type { AssistantCtx } from '@/lib/assistant/types'
import { missingForFinish, type TestRow, type ItemRow } from '@/lib/containment-test'
import {
  cleanHeader, cleanItems, mergeItems, hydroQuestions, blankItem, sameLabel, knownFromSiteSurvey, knownFromTest, mergeKnown, type DraftItem,
} from '@/lib/assistant/hydro-test'

// RP Assist filling out a hydro test report. The pure rules first (what it asks for is exactly what Finish refuses
// without), then the two tools against an in-memory database: what is pre-filled, that nothing from another company
// or another person's own-only tests leaks in, that nothing is written without confirm:true, and that it only ever
// makes a DRAFT (never a signature, never finished).

const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

const testRow = (over: Partial<TestRow> = {}): TestRow => ({
  id: 't1', company_id: 'c1', job_id: null, site_id: null, state: 'VA', sump_test_kind: 'full', test_date: '2026-12-01', method_by: 'industry', reason: 'routine',
  signature: null, signed_at: null, next_due: null, status: 'draft', pdf_document_id: null, pdf_path: null, sent_to: null, sent_at: null, created_by: 'u1', created_at: '', updated_at: '',
  site_number: '40048', facility_name: '7-Eleven', facility_id: null, address: '1 Main St', city: 'Winchester', zip: '22602', county: null, facility_contact: null, contact_phone: null,
  owner_name: null, owner_address: null, owner_city: null, owner_state: null, owner_zip: null, owner_phone: null, weather: null, temperature: null,
  tester_name: 'Bob Tech', tester_cert: null, tester_cert_type: null, tester_phone: null, tester_email: null, method_other: null, test_equipment: null, equipment_precision: null,
  gauge_range: null, reason_other: null, comments: null, notes: null,
  ...over,
} as unknown as TestRow)

const asRows = (items: DraftItem[]) => items.map(i => ({ ...i, id: i.id ?? '', test_id: i.test_id ?? '' })) as ItemRow[]

describe('hydro test rules', () => {
  it('"needed" is exactly what Finish refuses without, less the signature (signed on the page)', () => {
    for (const state of ['MD', 'VA', 'XX']) {
      const empty = testRow({ state, address: null, tester_name: null })
      expect(hydroQuestions(empty, []).needed).toEqual(missingForFinish(empty, []).filter(m => m !== 'Tester signature'))
      const items = [{ ...blankItem('udc', state, 1), label: '1/2' }, { ...blankItem('spill_bucket', state, 2), label: 'RUL', result: 'pass' as const }]
      const t = testRow({ state })
      const q = hydroQuestions(t, items)
      expect(q.needed).toEqual(missingForFinish(t, asRows(items)).filter(m => m !== 'Tester signature'))
      const udc = q.needed.find(m => m.startsWith('UDC 1/2: '))
      expect(udc).toMatch(/starting level, start time, ending level, end time, level change, pass or fail/)
      if (state === 'MD') expect(udc).not.toMatch(/sensors/)
      else expect(udc).toMatch(/sensors put back and working \(yes \/ no \/ N\/A\)$/)
      expect(q.needed).not.toContain('Tester signature')
      expect(q.on_the_page.join(' ')).toMatch(/signed on the test page, never by RP Assist/)
    }
    expect(hydroQuestions(testRow({ state: 'MD' }), []).needed).toContain('MDE certification # (MDIC-…)')
    expect(hydroQuestions(testRow({ state: 'VA' }), []).needed).not.toContain('MDE certification # (MDIC-…)')
  })

  it('every box each form prints is needed now, and form_asks only checks the date (Trae, 12/10/26)', () => {
    const md = hydroQuestions(testRow({ state: 'MD', facility_id: null, owner_name: null, weather: null }), [{ ...blankItem('stp', 'MD', 1), label: 'RUL' }])
    const mdNeed = md.needed.join(' | ')
    expect(mdNeed).toMatch(/MDE facility ID #/); expect(mdNeed).toMatch(/UST owner name/); expect(mdNeed).toMatch(/Weather/)
    expect(mdNeed).toMatch(/STP RUL: product, single or double wall, starting level/)
    expect(mdNeed).not.toMatch(/Facility contact|sensors/)
    const va = hydroQuestions(testRow({ state: 'VA', facility_id: null, facility_contact: null, test_equipment: null }), [{ ...blankItem('udc', 'VA', 1), label: '1/2' }])
    const vaNeed = va.needed.join(' | ')
    expect(vaNeed).toMatch(/State facility ID #/); expect(vaNeed).toMatch(/Test equipment used/)
    expect(va.needed).not.toContain('Facility contact')   // Trae, 12/10/26: may stay blank for customers with no contact on file
    expect(vaNeed).toMatch(/UDC 1\/2: material \(fiberglass or poly\), liquid and debris removed\?/)
    expect(vaNeed).toMatch(/sensors put back and working/)
    expect(vaNeed).not.toMatch(/UST owner/)
    // A spill bucket has no sensor or penetration question.
    const bucket = hydroQuestions(testRow({ state: 'VA' }), [{ ...blankItem('spill_bucket', 'VA', 1), label: 'RUL' }]).needed.join(' | ')
    expect(bucket).not.toMatch(/sensors|penetration/)
    // The date is asked about until the person gave it; nothing else is left in form_asks.
    expect(va.form_asks).toEqual([expect.stringMatching(/^Test date/)])
    expect(hydroQuestions(testRow(), [], { dateGiven: true }).form_asks).toEqual([])
  })

  it('times are military: "1:05 PM" is saved as 13:05, and something that is not a time is sent back', () => {
    const { items, errors } = cleanItems([
      { kind: 'udc', label: '7/8', start_time: '1:05 PM', end_time: '1405' },
      { kind: 'udc', label: '5/6', start_time: 'after lunch' },
    ])
    expect(items[0]).toMatchObject({ start_time: '13:05', end_time: '14:05' })
    expect(items[1].start_time).toBeUndefined()
    expect(errors).toEqual([expect.stringMatching(/item 2 \(5\/6\): start_time "after lunch" is not a time\. Use military time, like 13:00/)])
  })

  it('checks what the model sends: a bad date or choice is an error, never a guess', () => {
    expect(cleanHeader({ test_date: '12/01/2026' }, TODAY).errors[0]).toMatch(/YYYY-MM-DD/)
    expect(cleanHeader({ test_date: '2999-01-01' }, TODAY).errors[0]).toMatch(/future/)
    expect(cleanHeader({ method_by: 'guess' }, TODAY).errors[0]).toMatch(/method_by/)
    const ok = cleanHeader({ test_date: '2026-12-01', facility_id: '  1234  ', signature: 'data:image/png;base64,xx', status: 'complete', next_due: '2029-12-01' }, TODAY)
    expect(ok.errors).toEqual([])
    expect(ok.patch).toEqual({ test_date: '2026-12-01', facility_id: '1234' })   // signature, status and next_due are never taken
    expect(cleanItems([{ kind: 'nonsense' }]).errors[0]).toMatch(/kind must be one of/)
    expect(cleanItems([{ kind: 'udc', result: 'maybe' }]).errors[0]).toMatch(/result must be one of/)
    expect(cleanItems([{ kind: 'udc', material: 'steel' }]).errors[0]).toMatch(/fiberglass or poly/)
    const it = cleanItems([{ kind: 'udc', label: '1/2', material: 'Fiberglass', result: 'PASS', debris_removed: 'yes', start_reading: '10 1/4"' }])
    expect(it.errors).toEqual([])
    expect(it.items[0]).toMatchObject({ kind: 'udc', label: '1/2', material: 'frp', result: 'pass', debris_removed: true, start_reading: '10 1/4"' })
  })

  it('matches items by kind + number, updates, removes and works out the level change', () => {
    const existing = [{ ...blankItem('udc', 'VA', 1), id: 'i1', test_id: 't1', label: '1/2' }] as ItemRow[]
    expect(sameLabel('Disp 1/2', '1/2')).toBe(true)
    expect(sameLabel('UDC #3/4', '3 / 4')).toBe(true)
    const m = mergeItems(existing, [
      { kind: 'udc', label: 'Disp 1/2', start_reading: '10"', end_reading: '10 1/8"', result: 'fail' },
      { kind: 'stp', label: 'RUL', result: 'pass' },
    ], 'VA')
    expect(m.errors).toEqual([])
    expect(m.items).toHaveLength(2)
    expect(m.items[0]).toMatchObject({ id: 'i1', result: 'fail', level_change: '0.125"' })
    expect(m.items[1]).toMatchObject({ id: null, kind: 'stp', label: 'RUL', sort_order: 2, method: 'hydrostatic' })
    // New readings replace a worked-out change; a change the person gave is kept.
    const again = mergeItems(m.items as ItemRow[], [{ kind: 'udc', label: '1/2', end_reading: '10"' }], 'VA')
    expect(again.items[0].level_change).toBe('0"')
    const given = mergeItems(m.items as ItemRow[], [{ kind: 'udc', label: '1/2', level_change: 'none' }], 'VA')
    expect(given.items[0].level_change).toBe('none')
    const rm = mergeItems(existing, [{ kind: 'udc', label: '1/2', remove: true }], 'VA')
    expect(rm.items).toHaveLength(0); expect(rm.removed).toHaveLength(1)
    expect(mergeItems(existing, [{ kind: 'stp', label: 'DSL', remove: true }], 'VA').errors[0]).toMatch(/not on this draft/)
    expect(mergeItems(existing, [{ kind: 'udc', item_id: randomUUID() }], 'VA').errors[0]).toMatch(/No item/)
  })

  it('reads the sumps and buckets off a site survey and an earlier test, never the old readings', () => {
    const k = knownFromSiteSurvey({ lists: {
      udcs: [{ v: { number: '1/2', material: 'Fiberglass', present: 'Yes' } }, { v: { number: '3/4', present: 'No' } }],
      stp_sumps: [{ v: { tank: 'RUL', material: 'Poly' } }],
      other_sumps: [{ v: { type: 'Transition sump', label: 'TS-1' } }],
      buckets: [{ v: { tank: 'PUL', purpose: 'Spill', wall: 'Double wall' } }, { v: { tank: 'RUL', purpose: 'Stage I vapor' } }],
    } }, 'site survey 2026-10-01')
    expect(k.map(x => `${x.kind}:${x.label}`)).toEqual(['udc:1/2', 'stp:RUL', 'transition:TS-1', 'spill_bucket:PUL', 'stage1_bucket:RUL'])
    expect(k[0]).toMatchObject({ material: 'frp' }); expect(k[3]).toMatchObject({ construction: 'dw' })
    const fromTest = knownFromTest([{ ...blankItem('udc', 'VA', 1), label: '1/2', material: 'plastic', start_reading: '9"', result: 'fail' } as never], 'hydro test')
    expect(fromTest[0]).not.toHaveProperty('start_reading'); expect(fromTest[0]).not.toHaveProperty('result')
    expect(mergeKnown(fromTest, k).filter(x => x.kind === 'udc')).toHaveLength(1)
  })
})

// ── The tools, against an in-memory database ──

const C1 = 'c1', C2 = 'c2'
const TECH = '00000000-0000-0000-0000-0000000000a1'
const OTHER_TECH = '00000000-0000-0000-0000-0000000000a2'
const SURVEYOR = '00000000-0000-0000-0000-0000000000a3'
let db: FakeDb

/** The fake gives ids only to the rpmail tables: the hydro tables get theirs here, like the real defaults. */
function adminOf(d: FakeDb) {
  return {
    from: (t: string) => {
      const q = d.client.from(t) as unknown as { insert: (v: unknown) => unknown }
      if (t === 'con_containment_tests' || t === 'con_containment_test_items') {
        const ins = q.insert.bind(q)
        q.insert = (v: unknown) => ins((Array.isArray(v) ? v : [v]).map((r: Record<string, unknown>) => ({ id: randomUUID(), ...r })))
      }
      return q
    },
  } as unknown as AssistantCtx['admin']
}

const ctxAs = (userId: string, role: string, fullName: string, extra: Partial<AssistantCtx> = {}): AssistantCtx => ({
  userId, role, blockedModules: [], complianceGranted: false, companyId: C1, fullName, page: null, cards: [], admin: adminOf(db), ...extra,
})
const tech = () => ctxAs(TECH, 'construction_tech', 'Bob Tech')

const json = (s: string) => JSON.parse(s.slice(s.indexOf('{')))

function seed() {
  // The state facility registries (VA DEQ, EPA) are never reached from a test: an empty answer unless a test says otherwise.
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ features: [] }), { headers: { 'content-type': 'application/json' } }))
  db = new FakeDb()
  db.tables.profiles = [{ id: TECH, company_id: C1, phone: '540-555-0101', email: 'bob@example.com' }]
  db.tables.con_sites = [
    { id: 's1', company_id: C1, site_number: '32311', address: '5 Market St', city: 'Frederick', state: null, zip: null, store_brand: '7-Eleven' },
    { id: 's2', company_id: C1, site_number: '32311', address: '5 Market St', city: 'Frederick', state: 'MD', zip: '21701', store_brand: '7-Eleven' },
    { id: 's3', company_id: C1, site_number: '40048', address: '1 Main St', city: 'Winchester', state: 'VA', zip: '22602', store_brand: '7-Eleven' },
    { id: 's4', company_id: C1, site_number: '55555', address: '9 Elm St', city: 'Nowhere', state: null, zip: null, store_brand: null },
    { id: 'x1', company_id: C2, site_number: '32311', address: 'OTHER COMPANY ADDRESS', city: 'Elsewhere', state: 'VA', zip: '22000', store_brand: 'Other Co' },
  ]
  db.tables.con_jobs = [
    { id: '11111111-1111-1111-1111-111111111111', company_id: C1, site_id: null, site_number: '32311', gas_brand: '7-Eleven', facility_address: null, stage: 'scheduled', job_number: '32311-26', work_order_number: 'WO1', date_received: '2026-11-01' },
    { id: '22222222-2222-2222-2222-222222222222', company_id: C1, site_id: null, site_number: '32311', gas_brand: '7-Eleven', facility_address: null, stage: 'complete', job_number: '32311-25', work_order_number: 'WO0', date_received: '2025-05-01' },
    { id: '33333333-3333-3333-3333-333333333333', company_id: C1, site_id: null, site_number: '40048', gas_brand: '7-Eleven', facility_address: null, stage: 'scheduled', job_number: '40048-A', work_order_number: 'WA', date_received: '2026-11-02' },
    { id: '44444444-4444-4444-4444-444444444444', company_id: C1, site_id: null, site_number: '40048', gas_brand: '7-Eleven', facility_address: null, stage: 'permitting', job_number: '40048-B', work_order_number: 'WB', date_received: '2026-11-03' },
    { id: '55555555-5555-5555-5555-555555555555', company_id: C2, site_number: '32311', stage: 'scheduled', job_number: 'OTHER-CO-JOB', date_received: '2026-12-01' },
  ]
  const finished = { status: 'complete', signature: 'data:image/png;base64,x', method_by: 'industry', reason: 'routine', sump_test_kind: 'full' }
  db.tables.con_containment_tests = [
    // Bob's own earlier tests elsewhere: a Maryland one (cert #) and a Virginia one (other equipment).
    { id: 'e-md', company_id: C1, created_by: TECH, state: 'MD', site_number: '99999', test_date: '2026-09-01', tester_name: 'Bob Tech', tester_cert: 'MDIC-2025-0042-T', tester_cert_type: 'mde_tech', test_equipment: 'Ruler + timer', equipment_precision: '1/16"', created_at: '2026-09-01T12:00:00Z', ...finished },
    { id: 'e-va', company_id: C1, created_by: TECH, state: 'VA', site_number: '88888', test_date: '2026-10-01', tester_name: 'Bob Tech', tester_cert: null, test_equipment: 'Incon gauge', equipment_precision: '0.01"', created_at: '2026-10-01T12:00:00Z', ...finished },
    // The last finished test at 32311 (another tech): facility ID / owner carry over, and its sumps.
    { id: 'prior', company_id: C1, created_by: OTHER_TECH, state: 'MD', site_number: '32311', facility_name: '7-Eleven', test_date: '2025-06-01', tester_name: 'Al Other', facility_id: 'MD-FAC-77', owner_name: '7-Eleven Inc', owner_phone: '800-555-0000', created_at: '2025-06-01T12:00:00Z', ...finished },
    // Another company's test at the same site number and by the same tester name: must never show.
    { id: 'leak', company_id: C2, created_by: 'zz', state: 'VA', site_number: '32311', test_date: '2026-11-30', tester_name: 'Bob Tech', tester_cert: 'MDIC-LEAK', facility_id: 'LEAK-FAC', test_equipment: 'LEAK GAUGE', created_at: '2026-11-30T12:00:00Z', ...finished },
  ]
  db.tables.con_containment_test_items = [
    { id: 'pi1', company_id: C1, test_id: 'prior', sort_order: 1, kind: 'udc', label: '1/2', material: 'frp', construction: 'dw', start_reading: '9"', end_reading: '9"', result: 'pass' },
    { id: 'pi2', company_id: C1, test_id: 'prior', sort_order: 2, kind: 'stp', label: 'RUL', material: 'plastic', result: 'pass' },
    { id: 'li1', company_id: C2, test_id: 'leak', sort_order: 1, kind: 'udc', label: 'LEAK', result: 'pass' },
  ]
  db.tables.site_surveys = [
    { id: 'ss1', company_id: C1, site_number: '40048', survey_date: '2026-10-15', created_by: OTHER_TECH, data: { lists: { udcs: [{ v: { number: '1/2' } }] } } },
    { id: 'ss2', company_id: C1, site_number: '40048', survey_date: '2026-09-15', created_by: TECH, data: { lists: { udcs: [{ v: { number: '5/6', material: 'Poly' } }], stp_sumps: [{ v: { tank: 'DSL' } }] } } },
  ]
  db.tables.con_surveys = []
  db.tables.con_survey_sumps = []
  db.tables.con_directory_sites = []
}

describe('hydro_test_lookup', () => {
  beforeEach(seed)

  it('pre-fills the site, the open job, the tester, the cert # and the sumps from what is on file', async () => {
    const r = json(await runTool('hydro_test_lookup', { site: '32311' }, tech()))
    expect(r.new_test).toBe(true)
    expect(r.form).toMatch(/^Maryland: MDE/)
    expect(r.prefilled).toMatchObject({ site_number: '32311', address: '5 Market St', city: 'Frederick', zip: '21701', state: 'MD',
      facility_id: 'MD-FAC-77', owner_name: '7-Eleven Inc', tester_name: 'Bob Tech', tester_phone: '540-555-0101',
      tester_cert: 'MDIC-2025-0042-T', test_equipment: 'Ruler + timer', test_date: TODAY })
    expect(r.job).toEqual({ job_id: '11111111-1111-1111-1111-111111111111', site: '32311', brand: '7-Eleven' })   // a tech sees what the test page shows them
    expect(r.known_items.map((k: { kind: string; label: string }) => `${k.kind}:${k.label}`)).toEqual(['udc:1/2', 'stp:RUL'])
    expect(JSON.stringify(r.known_items)).not.toMatch(/"9\\"|pass/)   // no old readings or results
    // Everything the form prints is needed: the owner's address was never on file, so it is asked for.
    expect(r.needed).toEqual(expect.arrayContaining(['UST owner address', 'At least one bucket or sump']))
    expect(r.needed).not.toContain('MDE facility ID #')
    expect(r.can_save).toBe(true)
    // Nothing from the other company.
    expect(JSON.stringify(r)).not.toMatch(/LEAK|OTHER COMPANY|OTHER-CO-JOB|Other Co/)
    // A look-up writes nothing.
    expect(db.t('con_containment_tests')).toHaveLength(4)
  })

  it('the office sees the job number, work order and stage too', async () => {
    const r = json(await runTool('hydro_test_lookup', { site: '32311' }, ctxAs('m1', 'construction_manager', 'Pat Manager')))
    expect(r.job).toMatchObject({ job: '32311-26', wo: 'WO1', stage: 'scheduled', link: '/construction/jobs/11111111-1111-1111-1111-111111111111' })
    expect(r.prefilled.tester_name).toBe('Pat Manager')
    expect(r.prefilled).not.toHaveProperty('tester_cert')   // Pat has no earlier Maryland test
  })

  it('takes cert # and equipment from the right state, and asks which job when there are two open ones', async () => {
    const r = json(await runTool('hydro_test_lookup', { site: '40048' }, tech()))
    expect(r.form).toMatch(/^Any other state: RPS Hydro Testing Report Form/)
    expect(r.prefilled.tester_cert).toBeUndefined()            // an MDE cert # is never put on the Virginia form
    expect(r.prefilled.test_equipment).toBe('Incon gauge')     // the Virginia test's equipment, not the Maryland one's
    expect(r.job).toBeNull()
    expect(r.job_choice).toHaveLength(2)
    expect(r.job_note).toMatch(/ask which one/)
    // Site surveys: a tech is shown only their own (as on the Site Surveys page).
    expect(r.known_items.map((k: { kind: string; label: string }) => `${k.kind}:${k.label}`)).toEqual(['udc:5/6', 'stp:DSL'])
  })

  it('asks for the state when the address cannot tell it, and notes an unknown site', async () => {
    expect(await runTool('hydro_test_lookup', { site: '55555' }, tech())).toMatch(/Ask whether the site is in Maryland/)
    const r = json(await runTool('hydro_test_lookup', { site: '55555', form: 'OTHER' }, tech()))
    expect(r.prefilled.state).toMatch(/not known/)
    const unknown = json(await runTool('hydro_test_lookup', { site: '70000', form: 'OTHER' }, tech()))
    expect(unknown.notes.join(' ')).toMatch(/No address on file/)
    expect(unknown.needed).toContain('Site address')
  })

  it('a viewer may look but is told it cannot fill one in', async () => {
    const r = json(await runTool('hydro_test_lookup', { site: '32311' }, ctxAs('v1', 'viewer', 'Vic Viewer')))
    expect(r.can_save).toBe(false)
    expect(r.tell).toMatch(/can look at hydro tests but not fill them in/)
  })
})

describe('save_hydro_test', () => {
  beforeEach(seed)
  const input = {
    site: '32311',
    header: { test_date: '2026-12-01', weather: 'Sunny', temperature: '45' },
    items: [
      { kind: 'udc', label: '1/2', material: 'fiberglass', construction: 'dw', start_time: '9:00', start_reading: '10"', end_time: '10:00', end_reading: '10"', result: 'pass' },
      { kind: 'spill_bucket', label: 'RUL', product: 'RUL', construction: 'sw', start_reading: '6"', end_reading: '6"', result: 'pass' },
    ],
  }

  it('without confirm it only previews: nothing is written and no button is made', async () => {
    const ctx = tech()
    const r = await runTool('save_hydro_test', input, ctx)
    expect(r).toMatch(/^READY \(needs confirmation\): start a new DRAFT hydro test for 32311/)
    const p = json(r)
    expect(p.items).toHaveLength(2)
    expect(p.items[0]).toMatchObject({ item: 'UDC 1/2', material: 'fiberglass', level_change: '0"', result: 'pass' })
    // Required boxes not given yet: the owner's address and the bucket's times. The UDC's "9:00" is read as military 09:00.
    expect(p.still_needed_for_finish).toEqual(['UST owner address', 'UST owner city', 'UST owner state', 'UST owner zip', 'RUL spill bucket: start time, end time'])
    expect(p.items[0]).toMatchObject({ start_time: '09:00', end_time: '10:00' })
    expect(db.t('con_containment_tests')).toHaveLength(4)
    expect(db.t('con_containment_test_items')).toHaveLength(3)
    expect(ctx.cards).toEqual([])
  })

  it('with confirm it makes a DRAFT in this company, by this person, never signed, and a button to open it', async () => {
    const ctx = tech()
    const r = await runTool('save_hydro_test', { ...input, confirm: true }, ctx)
    expect(r).toMatch(/^Done: started the DRAFT hydro test for 32311/)
    expect(r).toMatch(/NOT signed, finished or emailed/)
    const { test_id } = json(r)
    const row = db.t('con_containment_tests').find(t => t.id === test_id)!
    expect(row).toMatchObject({ company_id: C1, created_by: TECH, status: 'draft', state: 'MD', site_number: '32311', test_date: '2026-12-01',
      job_id: '11111111-1111-1111-1111-111111111111', facility_id: 'MD-FAC-77', tester_name: 'Bob Tech', tester_cert: 'MDIC-2025-0042-T', weather: 'Sunny' })
    expect(row.signature).toBeUndefined()
    expect(row.signed_at).toBeUndefined()
    expect(row.pdf_path).toBeUndefined()
    const items = db.t('con_containment_test_items').filter(i => i.test_id === test_id)
    expect(items.map(i => [i.sort_order, i.kind, i.label, i.company_id, i.result])).toEqual([[1, 'udc', '1/2', C1, 'pass'], [2, 'spill_bucket', 'RUL', C1, 'pass']])
    expect(ctx.cards).toEqual([{ kind: 'open', label: 'Hydro test draft: 32311 · 7-Eleven (2026-12-01)', href: `/construction/surveys/tests/${test_id}`, note: 'Sign and press Finish there' }])
  })

  it('keeps a cert # the person gave over the one on file', async () => {
    const r = await runTool('save_hydro_test', { ...input, header: { ...input.header, tester_cert: 'MDIC-2026-0001-T' }, confirm: true }, tech())
    expect(db.t('con_containment_tests').find(t => t.id === json(r).test_id)!.tester_cert).toBe('MDIC-2026-0001-T')
  })

  it('updates a draft: changes one item, adds one, takes one off, and leaves the rest', async () => {
    const first = json(await runTool('save_hydro_test', { ...input, confirm: true }, tech())).test_id
    const look = json(await runTool('hydro_test_lookup', { test_id: first }, tech()))
    expect(look.items_on_draft).toHaveLength(2)
    expect(look.form_asks.join(' ')).not.toMatch(/Test date/)
    const ctx = tech()
    const r = await runTool('save_hydro_test', { test_id: first, header: { facility_id: 'MD-NEW-1' }, items: [
      { kind: 'udc', label: 'Disp 1/2', end_reading: '9 7/8"', result: 'fail', failure_reported_at: '12/1 10:30' },
      { kind: 'stp', label: 'RUL', result: 'pass' },
      { kind: 'spill_bucket', label: 'RUL', remove: true },
    ], confirm: true }, ctx)
    expect(r).toMatch(/^Done: updated/); expect(r).toMatch(/1 taken off/)
    const t = db.t('con_containment_tests').find(x => x.id === first)!
    expect(t).toMatchObject({ facility_id: 'MD-NEW-1', status: 'draft', weather: 'Sunny' })
    const items = db.t('con_containment_test_items').filter(i => i.test_id === first)
    expect(items.map(i => `${i.kind}:${i.label}:${i.result}`).sort()).toEqual(['stp:RUL:pass', 'udc:1/2:fail'])
    expect(items.find(i => i.kind === 'udc')).toMatchObject({ level_change: '-0.125"', start_reading: '10"' })
    expect(items.every(i => i.company_id === C1)).toBe(true)
    expect(db.t('con_containment_tests')).toHaveLength(5)   // updated, not a second test
  })

  it('refuses a finished test, another company\'s test and a field surveyor opening someone else\'s draft', async () => {
    expect(await runTool('save_hydro_test', { test_id: randomUUID(), confirm: true }, tech())).toMatch(/No hydro test with that id/)
    db.tables.con_containment_tests.push({ id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', company_id: C1, created_by: OTHER_TECH, status: 'complete', state: 'VA', site_number: '40048', test_date: '2026-11-01' })
    expect(await runTool('save_hydro_test', { test_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', items: [{ kind: 'udc', result: 'pass' }], confirm: true }, tech())).toMatch(/only fills drafts/)
    db.tables.con_containment_tests.push({ id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', company_id: C2, created_by: 'zz', status: 'draft', state: 'VA', site_number: '32311', test_date: '2026-11-01' })
    expect(await runTool('hydro_test_lookup', { test_id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' }, tech())).toMatch(/No hydro test with that id/)
    db.tables.con_containment_tests.push({ id: 'cccccccc-cccc-cccc-cccc-cccccccccccc', company_id: C1, created_by: OTHER_TECH, status: 'draft', state: 'VA', site_number: '40048', test_date: '2026-11-01' })
    const surveyor = ctxAs(SURVEYOR, 'field_surveyor', 'Sam Surveyor')
    expect(await runTool('hydro_test_lookup', { test_id: 'cccccccc-cccc-cccc-cccc-cccccccccccc' }, surveyor)).toMatch(/No hydro test with that id/)
    // ...while the tech (the test page shows construction techs every test) can.
    expect(json(await runTool('hydro_test_lookup', { test_id: 'cccccccc-cccc-cccc-cccc-cccccccccccc' }, tech())).test_id).toBe('cccccccc-cccc-cccc-cccc-cccccccccccc')
  })

  it('takes the facility ID and county from the site when no earlier test has one', async () => {
    db.tables.con_sites.find(r => r.id === 's3')!.state_facility_id = '3015686'
    db.tables.con_sites.find(r => r.id === 's3')!.county = 'Frederick'
    const r = json(await runTool('hydro_test_lookup', { site: '40048', no_job: true }, tech()))
    expect(r.prefilled).toMatchObject({ facility_id: '3015686', county: 'Frederick' })
    expect(db.tables.con_sites.find(r => r.id === 's3')!.state_facility_id).toBe('3015686')
  })

  it('looks a site with no facility ID up in the state registry by address, and writes nothing from a look-up', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ features: [
      { attributes: { TANK_FAC_ID: '6001234', TANK_FAC_NAME: '7-Eleven 40048', REGISTERED_ADDRESS1: '1 Main St', REGISTERED_CITY: 'Winchester', REGISTERED_ZIP_CODE: '22602', COUNTY: 'Winchester City', NUMBER_ACTIVE_UST: 3 } },
      { attributes: { TANK_FAC_ID: '1009999', TANK_FAC_NAME: 'Somewhere Else', REGISTERED_ADDRESS1: '1 Main St', REGISTERED_CITY: 'Lebanon', REGISTERED_ZIP_CODE: '24266', COUNTY: 'Russell', NUMBER_ACTIVE_UST: 2 } },
    ] }), { headers: { 'content-type': 'application/json' } }))
    const r = json(await runTool('hydro_test_lookup', { site: '40048', no_job: true }, tech()))
    expect(r.prefilled).toMatchObject({ facility_id: '6001234', county: 'Winchester City' })
    expect(db.tables.con_sites.find(r => r.id === 's3')!.state_facility_id ?? null).toBeNull()   // RP Assist only reads
  })

  it('a field surveyor does not get another person\'s earlier tests at the site', async () => {
    const r = json(await runTool('hydro_test_lookup', { site: '32311' }, ctxAs(SURVEYOR, 'field_surveyor', 'Sam Surveyor')))
    expect(r.prefilled.facility_id).toBeUndefined()
    expect(r.known_items).toBeUndefined()
  })

  it('will not save while it is not clear which job, or with a bad reading choice', async () => {
    const r = await runTool('save_hydro_test', { site: '40048', items: [{ kind: 'udc', result: 'pass' }], confirm: true }, tech())
    expect(r).toMatch(/more than one open job/)
    expect(await runTool('save_hydro_test', { site: '40048', no_job: true, items: [{ kind: 'udc', result: 'ok' }], confirm: true }, tech())).toMatch(/^Not saved\. Fix these/)
    expect(db.t('con_containment_tests')).toHaveLength(4)
    const ok = await runTool('save_hydro_test', { site: '40048', job_id: '44444444-4444-4444-4444-444444444444', items: [{ kind: 'udc', label: '5/6', result: 'pass' }], confirm: true }, tech())
    expect(db.t('con_containment_tests').find(t => t.id === json(ok).test_id)).toMatchObject({ job_id: '44444444-4444-4444-4444-444444444444', state: 'VA' })
  })

  it('does not save in the same question as reading mail', async () => {
    const r = await runTool('save_hydro_test', { ...input, confirm: true }, ctxAs(TECH, 'construction_tech', 'Bob Tech', { mailSeen: new Set(['list']) }))
    expect(r).toMatch(/^Not done: email was read/)
    expect(db.t('con_containment_tests')).toHaveLength(4)
  })

  it('does not write if the draft was finished on the page after the preview', async () => {
    const first = json(await runTool('save_hydro_test', { ...input, confirm: true }, tech())).test_id
    const ctx = tech()
    // Someone presses Finish on the page between the load and the write.
    const admin = ctx.admin
    ctx.admin = { from: (t: string) => {
      const q = admin.from(t) as unknown as { update: (v: unknown) => unknown }
      if (t === 'con_containment_tests') { const up = q.update.bind(q); q.update = (v: unknown) => { db.t('con_containment_tests').find(x => x.id === first)!.status = 'complete'; return up(v) } }
      return q
    } } as unknown as AssistantCtx['admin']
    const r = await runTool('save_hydro_test', { test_id: first, header: { weather: 'Rain' }, confirm: true }, ctx)
    expect(r).toMatch(/no longer a draft/)
    expect(db.t('con_containment_tests').find(x => x.id === first)!.weather).toBe('Sunny')
  })
})

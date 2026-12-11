import { describe, expect, it } from 'vitest'
import {
  buildTruckPartsReport, canSeeTruckParts, normTruck, cleanPartInputs, lineIssues, personByEmail, personByName, rangeFor, truckOwners,
  whoSent, type Person, type ReportDoc, type ReportLine,
} from '@/lib/truck-parts'

const people: Person[] = [
  { key: 'p:1', name: 'Cory Davis', emails: ['cdavis.rp@gmail.com'] },
  { key: 'p:2', name: 'Caleb Martinelli', emails: ['cmartinelli.rp@gmail.com'] },
  { key: 'p:3', name: 'Donte Moore', emails: ['dmoore.rp@gmail.com'] },
  { key: 't:4', name: 'Trevor Sulser', emails: [] },
  { key: 'p:5', name: 'Chris Hullihen', emails: ['chullihen.rp@gmail.com'] },
]
let n = 0
const doc = (o: Partial<ReportDoc>): ReportDoc => ({
  id: `d${++n}`, sender: null, sender_email: null, received_at: '2026-12-01T15:00:00Z', work_date: '2026-12-01', site: '33453',
  wo: null, truck: null, technician: null, extract_status: 'done', unread_pages: 0, parts_person: null, parts_checked_at: null, ...o,
})
const line = (doc_id: string, o: Partial<ReportLine>): ReportLine => ({
  doc_id, line_no: 1, qty: 1, description: 'Seal pack', part_number: null, source: 'back', part_id: null,
  cat_part_number: null, cat_description: null, sell_price: null, ...o,
})

describe('who the parts count for', () => {
  it('finds people by email, the part before the @, and by name', () => {
    expect(personByEmail('CDavis.rp@gmail.com', people)?.key).toBe('p:1')
    expect(personByEmail('dmoore.rp@icloud.com', people)?.key).toBe('p:3')
    expect(personByEmail('rpinvoicing@gmail.com', people)).toBeNull()
    expect(personByName('Cory Davis', people)?.key).toBe('p:1')
    expect(personByName('C. Davis', people)?.key).toBe('p:1')
    expect(personByName('Caleb', people)?.key).toBe('p:2')
    expect(personByName('CM', people)?.key).toBe('p:2')
    expect(personByName('CAM', people)?.key).toBe('p:2')
    expect(personByName('CXH', people)?.key).toBe('p:5')
    expect(personByName('C', people)).toBeNull()
    expect(personByName('Chris', [...people, { key: 'p:9', name: 'Chris Baker', emails: [] }])).toBeNull()
  })
  it('own mailbox first, then the truck the sender usually drives, then the name on the ticket', () => {
    const own = [
      doc({ sender: 'Cory Davis', sender_email: 'cdavis.rp@gmail.com', truck: 'OO15' }),
      doc({ sender: 'Cory Davis', sender_email: 'cdavis.rp@gmail.com', truck: 'oo-15' }),
      doc({ sender: 'Caleb Martinelli', sender_email: 'cmartinelli.rp@gmail.com', truck: 'BB2' }),
    ]
    const trucks = truckOwners(own, people)
    expect(trucks.get(normTruck('OO15'))?.key).toBe('p:1')
    expect(normTruck('ee-5')).toBe(normTruck('E5'))
    expect(trucks.has('BB2')).toBe(false) // only one ticket with it
    expect(whoSent(own[0], people, trucks).how).toBe('own')
    const fwd = doc({ sender: 'RPS Invoicing', sender_email: 'rpinvoicing@gmail.com', truck: 'OO15', technician: 'Caleb Martinelli' })
    expect(whoSent(fwd, people, trucks)).toMatchObject({ how: 'truck', person: { key: 'p:1' } })
    const byName = doc({ sender: 'RPS Invoicing', sender_email: 'rpinvoicing@gmail.com', technician: 'Caleb M' })
    expect(whoSent(byName, people, trucks)).toMatchObject({ how: 'name', person: { key: 'p:2' } })
    const truckInName = doc({ sender: 'RPS Invoicing', sender_email: 'rpinvoicing@gmail.com', technician: 'O15' })
    expect(whoSent(truckInName, people, trucks)).toMatchObject({ how: 'truck', person: { key: 'p:1' } })
    const newHire = doc({ sender: 'RPS Invoicing', sender_email: 'rpinvoicing@gmail.com', technician: 'Paul Encinas' })
    expect(whoSent(newHire, people, trucks)).toMatchObject({ how: 'name', person: { name: 'Paul Encinas' } })
    const nobody = doc({ sender: 'RPS Invoicing', sender_email: 'rpinvoicing@gmail.com', technician: 'XZ' })
    expect(whoSent(nobody, people, trucks)).toMatchObject({ how: 'none', person: null })
    expect(whoSent({ ...nobody, parts_person: 't:4' }, people, trucks)).toMatchObject({ how: 'set', person: { key: 't:4' } })
  })
  it('a sender with no login is counted by their name', () => {
    const d = doc({ sender: 'Josh Christesen', sender_email: 'joshchristesen.rp@gmail.com' })
    expect(whoSent(d, people, new Map())).toMatchObject({ how: 'own', person: { name: 'Josh Christesen' } })
  })
})

describe('what needs fixing on a line', () => {
  it('flags unpriced, unreadable and odd quantities', () => {
    expect(lineIssues({ qty: 1, description: 'Seal pack', part_number: 'VDR-0514100-30', part_id: 'x' })).toEqual([])
    expect(lineIssues({ qty: 1, description: 'Seal pack', part_number: 'VDR-0514100-30', part_id: null })).toEqual(['pn_not_found'])
    expect(lineIssues({ qty: 2, description: 'Gloves', part_number: null, part_id: null })).toEqual(['no_pn'])
    expect(lineIssues({ qty: null, description: 'Gloves', part_number: null, part_id: null })).toEqual(['no_qty', 'no_pn'])
    expect(lineIssues({ qty: 250, description: 'sensor wire', part_number: null, part_id: 'x' })).toEqual([])
    expect(lineIssues({ qty: 5800, description: '12g wire', part_number: null, part_id: 'x' })).toEqual(['big_qty'])
    expect(lineIssues({ qty: 64, description: 'Seal pack', part_number: null, part_id: 'x' })).toEqual(['big_qty'])
    expect(lineIssues({ qty: 1, description: 'UPM (part # unclear)', part_number: 'M1388?', part_id: null })).toEqual(['unclear', 'pn_not_found'])
  })
})

describe('the report', () => {
  it('totals by person, prices what it can, and lists the tickets to fix', () => {
    const a = doc({ sender: 'Cory Davis', sender_email: 'cdavis.rp@gmail.com', truck: 'OO15', work_date: '2026-12-02' })
    const b = doc({ sender: 'RPS Invoicing', sender_email: 'rpinvoicing@gmail.com', technician: 'nobody here', work_date: '2026-12-03' })
    const c = doc({ sender: 'Cory Davis', sender_email: 'cdavis.rp@gmail.com', work_date: '2026-11-01' })
    const lines = [
      line(a.id, { qty: 2, part_number: '794380-208', part_id: 'x', sell_price: 100 }),
      line(a.id, { line_no: 2, qty: null, description: 'Gloves' }),
      line(b.id, { qty: 1, part_number: 'ABC123' }),
    ]
    const r = buildTruckPartsReport({ docs: [a, b, c], lines, people, from: '2026-12-01' })
    expect(r.totals).toMatchObject({ tickets: 2, withParts: 2, lines: 3, priced: 1, value: 200, problemTickets: 2 })
    expect(r.people[0]).toMatchObject({ key: 'p:1', tickets: 1, lines: 2, pieces: 3, value: 200, trucks: ['OO15'] })
    expect(r.people.at(-1)).toMatchObject({ key: 'none', name: 'Not identified' })
    expect(r.rows[0].doc.id).toBe(b.id) // newest first
    expect(r.rows[0].issues).toEqual(['pn_not_found', 'who'])
    // "Parts are right" clears the line problems but not an unknown person.
    const checked = buildTruckPartsReport({ docs: [{ ...b, parts_checked_at: '2026-12-11T00:00:00Z' }], lines, people })
    expect(checked.rows[0].issues).toEqual(['who'])
  })
  it('counts a ticket sent twice once, and waits for a ticket still being read', () => {
    const now = Date.parse('2026-12-11T15:00:00Z')
    const tech = doc({ sender: 'Cory Davis', sender_email: 'cdavis.rp@gmail.com', wo: 'WOT2131691', received_at: '2026-12-10T15:00:00Z' })
    const fwd = doc({ sender: 'Cory Davis', sender_email: 'cdavis.rp@gmail.com', wo: 'WOT2131691', received_at: '2026-12-10T16:00:00Z' })
    const noParts = doc({ sender: 'Cory Davis', sender_email: 'cdavis.rp@gmail.com', wo: 'WOT2131691', received_at: '2026-12-10T16:30:00Z' })
    const second = doc({ sender: 'Cory Davis', sender_email: 'cdavis.rp@gmail.com', wo: 'WOT2131691', received_at: '2026-12-10T17:00:00Z' })
    const lines = [line(tech.id, { qty: 2 }), line(fwd.id, { qty: 2 }), line(second.id, { qty: 1, part_number: 'GRD-61VSA-1020-EV1' })]
    const r = buildTruckPartsReport({ docs: [tech, fwd, noParts, second], lines, people, now })
    expect(r.doubles).toBe(2) // the forward and the copy with no parts
    expect(r.rows.map(x => x.doc.id).sort()).toEqual([tech.id, second.id].sort()) // different parts = a second ticket
    // A copy fixed by hand wins, and the other copies at that stop go.
    const fixedFwd = { ...fwd, parts_checked_at: '2026-12-11T00:00:00Z' }
    const r2 = buildTruckPartsReport({ docs: [tech, fixedFwd, second], lines, people, now })
    expect(r2.rows.map(x => x.doc.id)).toEqual([fwd.id])
    const fresh = doc({ sender: 'RPS Invoicing', sender_email: 'rpinvoicing@gmail.com', extract_status: 'pending', received_at: '2026-12-11T14:00:00Z' })
    const stale = doc({ sender: 'RPS Invoicing', sender_email: 'rpinvoicing@gmail.com', extract_status: 'skipped', received_at: '2026-10-01T14:00:00Z' })
    const r3 = buildTruckPartsReport({ docs: [fresh, stale], lines: [], people, now })
    expect(r3.rows.find(x => x.doc.id === fresh.id)?.issues).toEqual([])
    expect(r3.rows.find(x => x.doc.id === stale.id)?.issues).toEqual(['not_read', 'who'])
  })
  it('only office and manager logins see it', () => {
    expect(canSeeTruckParts('office_staff')).toBe(true)
    expect(canSeeTruckParts('parts_manager')).toBe(true)
    for (const r of ['service_tech', 'construction_tech', 'mechanic', 'shop_employee', 'construction_superintendent', null]) {
      expect(canSeeTruckParts(r), String(r)).toBe(false)
    }
  })
})

describe('typed parts and dates', () => {
  it('keeps only sane lines', () => {
    expect(cleanPartInputs('x')).toBeNull()
    expect(cleanPartInputs([{ qty: 2, description: ' Seal  pack ', part_number: ' VDR-1 ', source: 'evil', part_id: 'nope' }, { description: '' }]))
      .toEqual([{ qty: 2, description: 'Seal pack', part_number: 'VDR-1', source: 'office', part_id: null }])
    expect(cleanPartInputs([{ qty: -1, description: 'x', part_id: '0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b' }]))
      .toEqual([{ qty: null, description: 'x', part_number: null, source: 'office', part_id: '0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b' }])
  })
  it('works out the date ranges', () => {
    expect(rangeFor(null, null, null, '2026-12-11')).toEqual({ key: 'all', from: null, to: null })
    expect(rangeFor('30', null, null, '2026-12-11')).toEqual({ key: '30', from: '2026-11-12', to: '2026-12-11' })
    expect(rangeFor('month', null, null, '2026-12-11')).toEqual({ key: 'month', from: '2026-12-01', to: '2026-12-11' })
    expect(rangeFor('last', null, null, '2026-01-05')).toEqual({ key: 'last', from: '2025-12-01', to: '2025-12-31' })
    expect(rangeFor('30', '2026-10-01', 'junk', '2026-12-11')).toEqual({ key: 'custom', from: '2026-10-01', to: null })
  })
})

import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { PDFDocument } from 'pdf-lib'
import { FakeDb } from '../rpmail/fakes'
import { runTool } from '@/lib/assistant/registry'
import { canFileDqf, type AssistantWho } from '@/lib/assistant/access'
import type { AssistantCtx } from '@/lib/assistant/types'
import { checkDates, nameFit, nameWords, namedIn, realDate } from '@/lib/assistant/tools/dqf-file'
import {
  KEEP_HOURS, MAX_ATTACH_BYTES, MAX_PER_MESSAGE, SHOW_BUDGET_BYTES, attachFolder, attachLabel, attachPath, checkNewAttachment, cleanRefs,
  isAttachmentId, newAttachmentId, pickShown, staleFiles, type AttachInfo, type StoredFile,
} from '@/lib/assistant/attachments'
import { loadAttachments, prepareAttachment, removeAttachments, sweepStaleAttachments } from '@/lib/assistant/attachments-server'
import { fileOnItem, isItemPath, itemFolder } from '@/lib/compliance-files'

// RP Assist filing a document a person attached in the chat into DQF & Certs.
//   1. Who may: exactly the people who can write on the DQF page (the access list included); never techs, mechanics or
//      shop logins, whatever list they are put on.
//   2. The attachment rules (what is accepted, ids that cannot climb out of the person's own folder, which files are shown).
//   3. The two tools against an in-memory database: nothing written without confirm:true, nothing from another company,
//      the page's own filing routine (file moved onto the item, dates set, what was there kept as an earlier copy), a card
//      to open the person's file, and the mail lock.

const C1 = 'c1', C2 = 'c2'
const OWNER = '00000000-0000-0000-0000-0000000000b1'
const OTHER_USER = '00000000-0000-0000-0000-0000000000b2'
const JOHN = '10000000-0000-4000-8000-000000000001'
const JANE = '10000000-0000-4000-8000-000000000002'
const FORMER = '10000000-0000-4000-8000-000000000003'
const OTHER_CO_JOHN = '10000000-0000-4000-8000-000000000009'
const MED = '20000000-0000-4000-8000-000000000001'
const MVR = '20000000-0000-4000-8000-000000000002'
const APP = '20000000-0000-4000-8000-000000000003'
const RETIRED = '20000000-0000-4000-8000-000000000004'
const OTHER_CO_TYPE = '20000000-0000-4000-8000-000000000009'
const OLD_PATH = `${C1}/${JOHN}/${MED}/1700000000000-old_card.pdf`
const ATT = 'a'.repeat(32) + '-med_card.pdf'
const json = (s: string) => JSON.parse(s.slice(s.indexOf('{')))

const who = (role: string, extra: Partial<AssistantWho> = {}): AssistantWho =>
  ({ userId: OWNER, role, blockedModules: [], complianceGranted: false, ...extra })

let db: FakeDb

/** The fake gives ids only to the rpmail tables: the DQF tables get theirs here, like the real defaults. */
function adminOf(d: FakeDb) {
  return {
    from: (t: string) => {
      const q = d.client.from(t) as unknown as { insert: (v: unknown) => unknown }
      if (['hr_employee_items', 'hr_item_history'].includes(t)) {
        const ins = q.insert.bind(q)
        q.insert = (v: unknown) => ins((Array.isArray(v) ? v : [v]).map((r: Record<string, unknown>) => ({ id: randomUUID(), ...r })))
      }
      return q
    },
    storage: d.client.storage,
    rpc: d.client.rpc,
  } as unknown as AssistantCtx['admin']
}

/** The answer the person said yes to: it showed the preview (person + requirement). */
const SHOWN = 'Ready to file med_card.pdf as Medical Examiner’s Certificate (and Annual MVR) for John Doe. Confirm?'
const attInfo = (id = ATT, userId = OWNER): AttachInfo => ({ id, name: id.slice(33), kind: 'pdf', path: attachPath(C1, userId, id), size: 20 })
const ctxAs = (role: string, extra: Partial<AssistantCtx> = {}): AssistantCtx => ({
  userId: OWNER, role, blockedModules: [], complianceGranted: false, companyId: C1, fullName: 'Owner Person', page: null, cards: [],
  admin: adminOf(db), attachments: new Map([[ATT, attInfo()]]), lastAnswer: SHOWN, ...extra,
})

function seed() {
  db = new FakeDb()
  const emp = { department: 'construction', job_title: 'Driver', hire_date: '2020-01-01', is_cdl: false, is_active: true, notify_employee: false }
  db.tables.hr_employees = [
    { id: JOHN, company_id: C1, full_name: 'John Doe', is_dot_driver: true, license_number: 'A12-345-678', ...emp },
    { id: JANE, company_id: C1, full_name: 'Jane Smith', is_dot_driver: false, license_number: null, ...emp, job_title: 'Office' },
    { id: FORMER, company_id: C1, full_name: 'Jon Doherty', is_dot_driver: true, license_number: null, ...emp, is_active: false },
    { id: OTHER_CO_JOHN, company_id: C2, full_name: 'John Doe', is_dot_driver: true, license_number: 'A12345678', ...emp },
  ]
  const t = { departments: null, notice_days: null, kind: null, issuer: null, regulation: null, description: null, notify: true }
  db.tables.hr_requirement_types = [
    { id: MED, company_id: C1, name: 'Medical Examiner\'s Certificate', category: 'dqf', applies_to: 'dot', expires: true, renewal_months: 24, sort_order: 1, is_active: true, ...t },
    { id: MVR, company_id: C1, name: 'Annual MVR', category: 'dqf', applies_to: 'dot', expires: true, renewal_months: 12, sort_order: 2, is_active: true, ...t },
    { id: APP, company_id: C1, name: 'Employment Application', category: 'dqf', applies_to: 'dot', expires: false, renewal_months: null, sort_order: 3, is_active: true, ...t },
    { id: RETIRED, company_id: C1, name: 'Clearinghouse Query', category: 'dqf', applies_to: 'cdl', expires: true, renewal_months: 12, sort_order: 4, is_active: false, ...t },
    { id: OTHER_CO_TYPE, company_id: C2, name: 'Medical Examiner\'s Certificate', category: 'dqf', applies_to: 'dot', expires: true, renewal_months: 24, sort_order: 1, is_active: true, ...t },
  ]
  db.tables.hr_employee_items = [
    { id: 'item-med', company_id: C1, employee_id: JOHN, type_id: MED, status: 'on_file', issued_date: '2024-11-01', expiration_date: '2026-11-01',
      cert_number: 'OLD-1', notes: null, document_path: OLD_PATH, document_name: 'old card.pdf', verified_at: null },
  ]
  db.tables.hr_item_history = []
  db.tables.hr_compliance_settings = [{ company_id: C1, emails_enabled: false, dqf_notice_days: [30], cert_notice_days: [30], overdue_repeat_days: 7 }]
  db.files.set(OLD_PATH, { data: Buffer.from('%PDF-old'), type: 'application/pdf' })
  db.files.set(attachPath(C1, OWNER, ATT), { data: Buffer.from('%PDF-1.4 new card'), type: 'application/pdf' })
}

// ── 1. Who may ───────────────────────────────────────────────
describe('who may file a document from RP Assist', () => {
  it('the DQF page\'s write roles, and anyone on the DQF access list who is not a tech, mechanic or shop login', () => {
    for (const role of ['owner', 'manager', 'construction_manager']) expect(canFileDqf(who(role)), role).toBe(true)
    // Not managers: no DQF by role since Trae, 12/11/26; the access list by name still lets them in.
    for (const role of ['construction_superintendent', 'construction_admin', 'viewer', 'office_staff', 'parts_manager', 'shop_manager']) {
      expect(canFileDqf(who(role)), role).toBe(false)
      expect(canFileDqf(who(role, { complianceGranted: true })), `${role} on the list`).toBe(true)
    }
    for (const role of ['service_tech', 'construction_tech', 'mechanic', 'shop_employee']) {
      expect(canFileDqf(who(role)), role).toBe(false)
      expect(canFileDqf(who(role, { complianceGranted: true })), `${role} on the list`).toBe(false)
    }
  })

  it('a DQF & Certs block in Settings → Users takes it away', () => {
    expect(canFileDqf(who('owner', { blockedModules: ['compliance'] }))).toBe(false)
  })
})

// ── 2. Attachment rules ──────────────────────────────────────
describe('attachment rules', () => {
  it('takes PDFs and pictures up to the size limit, and says why anything else is refused', () => {
    expect(checkNewAttachment({ name: 'card.pdf', type: 'application/pdf', size: 1000 })).toEqual({ name: 'card.pdf', ext: 'pdf', kind: 'pdf', size: 1000 })
    expect(checkNewAttachment({ name: 'IMG_1.JPG', type: '', size: 10 })).toMatchObject({ kind: 'image', ext: 'jpg' })
    expect(checkNewAttachment({ name: 'image.png', type: 'image/png', size: 10 })).toMatchObject({ kind: 'image', ext: 'png' })
    expect(checkNewAttachment({ name: 'IMG_2.HEIC', type: 'image/heic', size: 10 })).toEqual({ error: expect.stringMatching(/HEIC/) })
    expect(checkNewAttachment({ name: 'notes.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 10 })).toEqual({ error: expect.stringMatching(/not a PDF or a picture/) })
    expect(checkNewAttachment({ name: 'card.pdf', type: 'application/pdf', size: 0 })).toEqual({ error: expect.stringMatching(/empty/) })
    expect(checkNewAttachment({ name: 'big.pdf', type: 'application/pdf', size: MAX_ATTACH_BYTES + 1 })).toEqual({ error: expect.stringMatching(/over 15 MB/) })
  })

  it('ids are 32 hex letters + a safe name with the right extension, and nothing else passes', () => {
    const hex = '0123456789abcdef'.repeat(2)
    expect(newAttachmentId('DOT Card (front).pdf', 'pdf', hex)).toBe(`${hex}-DOT_Card_front_.pdf`)
    expect(newAttachmentId('photo', 'jpg', hex)).toBe(`${hex}-photo.jpg`)
    expect(newAttachmentId('scan.jpeg', 'jpg', hex)).toBe(`${hex}-scan.jpeg`)
    expect(newAttachmentId('../../etc/passwd', 'pdf', hex)).toBe(`${hex}-etc_passwd.pdf`)
    for (const id of [newAttachmentId('DOT Card (front).pdf', 'pdf', hex), newAttachmentId('../../x', 'png', hex)]) expect(isAttachmentId(id), id).toBe(true)
    for (const bad of [`${hex}-../x.pdf`, `${hex}-a/b.pdf`, `${hex}-x..pdf`, `${hex.toUpperCase()}-x.pdf`, `${hex}-x.exe`, `${hex}-x`, 'x.pdf', `${hex}x.pdf`, 42, null])
      expect(isAttachmentId(bad), String(bad)).toBe(false)
    expect(attachPath(C1, OWNER, ATT)).toBe(`_assist/${C1}/${OWNER}/${ATT}`)
    expect(attachLabel(ATT)).toBe(`Attached file "med_card.pdf" (attachment_id: ${ATT})`)
  })

  it('what the browser sends is cleaned: valid ids only, no repeats, at most three, name and kind read from the id', () => {
    const b = 'b'.repeat(32), c = 'c'.repeat(32), d = 'd'.repeat(32)
    const refs = cleanRefs([
      { id: ATT, name: 'SOMETHING ELSE.exe', kind: 'image', size: 99 }, { id: ATT, size: 1 }, { id: '../../x.pdf' },
      { id: `${b}-photo.jpg`, size: -5 }, { id: `${c}-x.pdf`, size: 1e12 }, { id: `${d}-y.pdf` },
    ])
    expect(refs).toHaveLength(MAX_PER_MESSAGE)
    expect(refs[0]).toEqual({ id: ATT, name: 'med_card.pdf', kind: 'pdf', size: 99 })
    expect(refs[1]).toEqual({ id: `${b}-photo.jpg`, name: 'photo.jpg', kind: 'image', size: 0 })
    expect(refs[2].size).toBe(MAX_ATTACH_BYTES)
    expect(cleanRefs('nope')).toEqual([])
  })

  it('Claude is shown the newest three still stored, within the byte budget; files over a day old are swept', () => {
    const f = (name: string, size = 100, created_at: string | null = null): [string, StoredFile] => [name, { name, size, created_at }]
    const stored = new Map([f('1'), f('2'), f('3'), f('4'), f('b1', SHOW_BUDGET_BYTES / 1.8), f('b2', SHOW_BUDGET_BYTES / 1.8)])
    expect([...pickShown(['1', '2', '3', '4'], stored)]).toEqual(['4', '3', '2'])
    expect([...pickShown(['1', 'gone', '2'], stored)]).toEqual(['2', '1'])
    expect([...pickShown(['1', 'b1', 'b2'], stored)]).toEqual(['b2', '1'])  // b1 would go over the byte budget
    expect([...pickShown(['1', 'huge'], new Map([f('1'), f('huge', MAX_ATTACH_BYTES + 1)]))]).toEqual(['1'])   // over the limit: never shown
    const now = Date.parse('2026-12-09T12:00:00Z')
    expect(staleFiles([
      { name: 'old', size: 1, created_at: new Date(now - (KEEP_HOURS + 1) * 3_600_000).toISOString() },
      { name: 'new', size: 1, created_at: new Date(now - 3_600_000).toISOString() },
      { name: 'unknown', size: 1, created_at: null },
    ], now)).toEqual(['old'])
  })
})

describe('attachments in storage', () => {
  beforeEach(seed)

  it('a new attachment gets a one-time upload ticket inside the person\'s own folder, and their old leftovers go', async () => {
    const twoDays = new Date(Date.now() - 48 * 3_600_000).toISOString()
    const mineOld = attachPath(C1, OWNER, 'e'.repeat(32) + '-old.pdf'), theirsOld = attachPath(C1, OTHER_USER, 'f'.repeat(32) + '-old.pdf')
    db.files.set(mineOld, { data: Buffer.from('x'), type: 'application/pdf', created_at: twoDays })
    db.files.set(theirsOld, { data: Buffer.from('x'), type: 'application/pdf', created_at: twoDays })
    const r = await prepareAttachment(adminOf(db), C1, OWNER, { name: 'Med Card.pdf', type: 'application/pdf', size: 1234 })
    if ('error' in r) throw new Error(r.error)
    expect(isAttachmentId(r.id)).toBe(true)
    expect(r.path).toBe(`${attachFolder(C1, OWNER)}/${r.id}`)
    expect(r).toMatchObject({ token: 'tok', name: 'Med_Card.pdf', kind: 'pdf', size: 1234 })
    expect(db.files.has(mineOld)).toBe(false)
    expect(db.files.has(theirsOld)).toBe(true)                            // another person's folder is never touched
    expect(await prepareAttachment(adminOf(db), C1, OWNER, { name: 'x.zip', type: 'application/zip', size: 5 })).toEqual({ error: expect.stringMatching(/not a PDF/) })
  })

  it('removing only ever deletes from the person\'s own folder', async () => {
    const theirs = attachPath(C1, OTHER_USER, ATT)
    db.files.set(theirs, { data: Buffer.from('%PDF-'), type: 'application/pdf' })
    expect(await removeAttachments(adminOf(db), C1, OWNER, [ATT, '../../' + ATT, `${C1}/${JOHN}/${MED}/x.pdf`, 7])).toBe(1)
    expect(db.files.has(attachPath(C1, OWNER, ATT))).toBe(false)
    expect(db.files.has(theirs)).toBe(true)
    expect(db.files.has(OLD_PATH)).toBe(true)
  })

  it('the daily sweep removes only waiting files', async () => {
    const removed: string[][] = []
    const admin = {
      rpc: async () => ({ data: ['_assist/c1/u/old.pdf', `${C1}/${JOHN}/${MED}/1-card.pdf`, '_assist/../c1/x.pdf', { assist_attachments_stale: '_assist/c1/u/old2.pdf' }], error: null }),
      storage: { from: () => ({ remove: async (p: string[]) => { removed.push(p); return { error: null } } }) },
    } as unknown as AssistantCtx['admin']
    expect(await sweepStaleAttachments(admin)).toBe(2)
    expect(removed).toEqual([['_assist/c1/u/old.pdf', '_assist/c1/u/old2.pdf']])
  })

  it('only files really in the person\'s folder can be filed; the newest are shown to Claude, the rest named', async () => {
    const pdf = Buffer.from(await (async () => { const d = await PDFDocument.create(); d.addPage(); return d.save() })())
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#fff' } }).png().toBuffer()
    const ids = ['1', '2', '3', '4'].map(n => n.repeat(32) + (n === '3' ? '-pic.png' : '-doc.pdf'))
    db.files.set(attachPath(C1, OWNER, ids[0]), { data: pdf, type: 'application/pdf' })
    db.files.set(attachPath(C1, OWNER, ids[1]), { data: Buffer.from('not a pdf at all'), type: 'application/pdf' })
    db.files.set(attachPath(C1, OWNER, ids[2]), { data: png, type: 'image/png' })
    db.files.set(attachPath(C1, OWNER, ids[3]), { data: pdf, type: 'application/pdf' })
    const elsewhere = '9'.repeat(32) + '-theirs.pdf'
    db.files.set(attachPath(C1, OTHER_USER, elsewhere), { data: pdf, type: 'application/pdf' })
    const gone = '8'.repeat(32) + '-gone.pdf'

    const r = await loadAttachments(adminOf(db), C1, OWNER, [...ids, elsewhere, gone, '../../evil.pdf'])
    expect([...r.available.keys()].sort()).toEqual([...ids].sort())
    expect(r.available.get(ids[0])).toMatchObject({ name: 'doc.pdf', kind: 'pdf', path: attachPath(C1, OWNER, ids[0]) })
    expect(r.shown).toBe(2)                                                 // 4 (pdf) and 3 (picture); 2 is not a real PDF
    expect(r.blocks.get(ids[3])?.map(b => b.type)).toEqual(['text', 'document'])
    expect(r.blocks.get(ids[2])?.[1]).toMatchObject({ type: 'image', source: { media_type: 'image/jpeg' } })
    expect((r.blocks.get(ids[1])?.[0] as { text: string }).text).toMatch(/cannot be shown: it is not really a PDF/)
    expect((r.blocks.get(ids[0])?.[0] as { text: string }).text).toMatch(/an earlier file, still stored but not shown again/)
    expect((r.blocks.get(elsewhere)?.[0] as { text: string }).text).toMatch(/no longer stored/)
    expect((r.blocks.get(gone)?.[0] as { text: string }).text).toMatch(/no longer stored/)
    expect(r.blocks.has('../../evil.pdf')).toBe(false)
  })
})

// ── 3. The tools ─────────────────────────────────────────────
describe('reading the document: names and dates', () => {
  it('a printed name fits regardless of order, suffixes and initials', () => {
    expect(nameWords('DOE, JOHN A. JR')).toEqual(['doe', 'john'])
    expect(nameFit('DOE, JOHN A', 'John Doe')).toBe('strong')
    expect(nameFit('Johnny Doe', 'John Doe')).toBe('strong')         // a longer form of the first name
    expect(nameFit('Doe, Jon', 'Jonathan Doe')).toBe('strong')        // a short form
    expect(nameFit('LEWIS, DREW MICHAEL', 'Andrew "Drew" Lewis')).toBe('strong')   // a nickname in quotes is a given name
    expect(nameFit('SMITH, MICHAEL', 'John Michael Smith')).toBe('strong')          // so is a middle name
    expect(nameFit('ASSIST, ZZ TEST', 'ZZ Test Assist (delete me)')).toBe('strong')  // a note in brackets is not the last name
    expect(nameFit('LEWIS, MARK', 'Andrew "Drew" Lewis')).toBe('partial')
    expect(nameFit('DOE, MARY', 'John Doe')).toBe('partial')
    expect(nameFit('SMITH, JANE', 'John Doe')).toBeNull()
    expect(nameFit('', 'John Doe')).toBeNull()
  })

  it('a bad or missing date is a question for the person, never a guess', () => {
    const exp = { expires: true, renewal_months: 24 }, set = { expires: true, renewal_months: null }, none = { expires: false, renewal_months: null }
    const today = '2026-12-09'
    expect(realDate('2026-02-30')).toBeNull()
    expect(realDate('2026-02-28')).toBe('2026-02-28')
    expect(checkDates({ issued_date: '2026-11-20' }, exp, today)).toEqual({ issued: '2026-11-20', expires: null, errors: [] })
    expect(checkDates({ issued_date: '11/20/2026' }, exp, today).errors[0]).toMatch(/YYYY-MM-DD/)
    expect(checkDates({ issued_date: '2027-01-01' }, exp, today).errors[0]).toMatch(/future/)
    expect(checkDates({ issued_date: '1950-01-01' }, exp, today).errors[0]).toMatch(/too far back/)
    expect(checkDates({ issued_date: '2026-11-20', expiration_date: '2026-11-01' }, exp, today).errors[0]).toMatch(/before issued_date/)
    expect(checkDates({ issued_date: '2026-11-20', expiration_date: '2045-01-01' }, exp, today).errors[0]).toMatch(/15 years/)
    expect(checkDates({}, exp, today).errors[0]).toMatch(/No issued_date/)
    expect(checkDates({ no_issued_date: true, expiration_date: '2027-01-01' }, exp, today).errors).toEqual([])
    expect(checkDates({ issued_date: '2026-11-20' }, set, today).errors[0]).toMatch(/no expiration date/)
    expect(checkDates({ issued_date: '2026-11-20', expiration_date: '2027-01-01' }, none, today).errors[0]).toMatch(/does not run out/)
  })
})

describe('a file over the size limit is never downloaded', () => {
  beforeEach(seed)

  it('is named with the reason from its listed size, without a download', async () => {
    const big = '7'.repeat(32) + '-big.pdf'
    db.files.set(attachPath(C1, OWNER, big), { data: Buffer.alloc(MAX_ATTACH_BYTES + 1), type: 'application/pdf' })
    const downloads: string[] = []
    const admin = adminOf(db) as unknown as { storage: { from: (b: string) => Record<string, unknown> } }
    const realFrom = admin.storage.from
    admin.storage = { from: (b: string) => { const s = realFrom(b); return { ...s, download: async (p: string) => { downloads.push(p); return (s.download as (p: string) => unknown)(p) } } } }
    const r = await loadAttachments(admin as unknown as AssistantCtx['admin'], C1, OWNER, [big])
    expect(downloads).toEqual([])
    expect(r.shown).toBe(0)
    expect((r.blocks.get(big)?.[0] as { text: string }).text).toMatch(/cannot be shown: it is over 15 MB/)
  })
})

describe('dqf_filing_lookup', () => {
  beforeEach(seed)

  it('finds the person the document names, shows their file, and never repeats a license number', async () => {
    const raw = await runTool('dqf_filing_lookup', { name: 'DOE, JOHN A', license_number: 'a12345678' }, ctxAs('owner'))
    expect(raw).not.toMatch(/A12|12345678|345-678/)
    const r = json(raw)
    expect(r.attachments).toEqual([{ attachment_id: ATT, file: 'med_card.pdf', kind: 'pdf' }])
    expect(r.people[0]).toMatchObject({ employee_id: JOHN, name: 'John Doe', fit: 'strong', license_matches: true })
    expect(r.people.map((p: { employee_id: string }) => p.employee_id)).not.toContain(OTHER_CO_JOHN)
    expect(r.file.employee_id).toBe(JOHN)
    expect(r.file.link).toBe(`/compliance/employees/${JOHN}`)
    expect(r.file.items.find((i: { type_id: string }) => i.type_id === MED)).toMatchObject({ requirement: 'Medical Examiner\'s Certificate', required: true, copy_on_file: true, issued: '2024-11-01' })
    expect(r.requirements.map((t: { type_id: string }) => t.type_id)).toEqual([MED, MVR, APP])   // the company's current ones only
  })

  it('says when no file is attached, and when nobody fits the name', async () => {
    const r = json(await runTool('dqf_filing_lookup', { name: 'Zed Nobody' }, ctxAs('owner', { attachments: new Map() })))
    expect(r.no_attachments).toMatch(/attach it/)
    expect(r.no_match).toMatch(/Nobody on file fits "Zed Nobody"/)
    expect(r.file).toBeUndefined()
  })

  it('a name that could be two people shows no file until one is picked', async () => {
    db.tables.hr_employees.push({ id: '10000000-0000-4000-8000-000000000004', company_id: C1, full_name: 'John Doeman', is_dot_driver: true, is_active: true, department: 'construction' })
    const r = json(await runTool('dqf_filing_lookup', { name: 'John Doe' }, ctxAs('owner')))
    expect(r.people.filter((p: { fit: string }) => p.fit === 'strong').length).toBe(2)
    expect(r.file).toBeUndefined()
    expect(json(await runTool('dqf_filing_lookup', { name: 'John Doe', employee_id: JOHN }, ctxAs('owner'))).file.employee_id).toBe(JOHN)
  })
})

describe('file_dqf_document', () => {
  beforeEach(seed)
  const input = { attachment_id: ATT, employee_id: JOHN, type_id: MED, issued_date: '2026-11-20', expiration_date: '2028-11-20' }
  const untouched = () => {
    expect(db.tables.hr_employee_items.find(i => i.id === 'item-med')).toMatchObject({ document_path: OLD_PATH, issued_date: '2024-11-01', cert_number: 'OLD-1' })
    expect(db.tables.hr_item_history).toEqual([])
    expect(db.files.has(attachPath(C1, OWNER, ATT))).toBe(true)
  }

  it('without confirm: a preview of who, what, the dates and the earlier copy; nothing changes', async () => {
    const ctx = ctxAs('owner')
    const r = await runTool('file_dqf_document', input, ctx)
    expect(r).toMatch(/^READY \(needs confirmation\): file "med_card.pdf" as Medical Examiner's Certificate for John Doe/)
    const p = json(r)
    expect(p).toMatchObject({ person: 'John Doe', requirement: 'Medical Examiner\'s Certificate', file: 'med_card.pdf', on_file_now: { status: 'on_file', copy: 'a copy is on file' } })
    expect(p.earlier_copy).toMatch(/kept as an earlier copy/)
    expect(ctx.cards).toEqual([])
    untouched()
  })

  it('with confirm: filed the way the DQF page files it, the old copy kept, and an Open card for the person\'s file', async () => {
    const ctx = ctxAs('owner')
    const r = await runTool('file_dqf_document', { ...input, cert_number: 'NEW-2', confirm: true }, ctx)
    expect(r).toMatch(/^Done: filed "med_card.pdf" as Medical Examiner's Certificate for John Doe/)
    expect(r).toMatch(/kept as an earlier copy/)
    const item = db.tables.hr_employee_items.find(i => i.id === 'item-med')!
    expect(item).toMatchObject({ status: 'on_file', issued_date: '2026-11-20', expiration_date: '2028-11-20', cert_number: 'NEW-2', document_name: 'med_card.pdf', verified_by: OWNER })
    expect(isItemPath(String(item.document_path), C1, { employee_id: JOHN, type_id: MED })).toBe(true)
    expect(db.files.get(String(item.document_path))?.data.toString()).toBe('%PDF-1.4 new card')      // the attached file, moved
    expect(db.files.has(attachPath(C1, OWNER, ATT))).toBe(false)
    expect(db.files.has(OLD_PATH)).toBe(true)                                                       // the old copy is kept
    expect(db.tables.hr_item_history).toEqual([expect.objectContaining({
      company_id: C1, item_id: 'item-med', document_path: OLD_PATH, document_name: 'old card.pdf', issued_date: '2024-11-01', expiration_date: '2026-11-01', cert_number: 'OLD-1', replaced_by: OWNER,
    })])
    expect(ctx.cards).toEqual([{ kind: 'open', label: 'Open John Doe\'s file', href: `/compliance/employees/${JOHN}`, note: 'Medical Examiner\'s Certificate' }])
    expect(ctx.attachments?.has(ATT)).toBe(false)
    // Asked again with the same file: it is no longer waiting, so nothing is filed twice.
    expect(await runTool('file_dqf_document', { ...input, confirm: true }, ctx)).toMatch(/^Not filed: that attachment is not waiting/)
    expect(db.tables.hr_item_history).toHaveLength(1)
  })

  it('a requirement not on the file yet is added; a renewal period works out the expiry; nothing is replaced', async () => {
    const preview = json(await runTool('file_dqf_document', { attachment_id: ATT, employee_id: JOHN, type_id: MVR, issued_date: '2026-11-20' }, ctxAs('owner')))
    expect(preview.expires).toBe('11/20/27 (worked out: issued + 12 months)')
    expect(preview.on_file_now).toBe('nothing yet')
    const ctx = ctxAs('owner')
    expect(await runTool('file_dqf_document', { attachment_id: ATT, employee_id: JOHN, type_id: MVR, issued_date: '2026-11-20', confirm: true }, ctx)).toMatch(/runs out 11\/20\/27/)
    const item = db.tables.hr_employee_items.find(i => i.type_id === MVR && i.employee_id === JOHN)!
    expect(item).toMatchObject({ company_id: C1, status: 'on_file', issued_date: '2026-11-20', expiration_date: null })
    expect(db.tables.hr_item_history).toEqual([])
  })

  it('warns about an older copy, an expired document, a former employee and someone not marked a DOT driver', async () => {
    const older = json(await runTool('file_dqf_document', { ...input, issued_date: '2024-01-01', expiration_date: '2025-01-01' }, ctxAs('owner')))
    expect(older.warnings.join(' ')).toMatch(/already run out/)
    expect(older.warnings.join(' ')).toMatch(/OLDER than the copy on file/)
    const former = json(await runTool('file_dqf_document', { ...input, employee_id: FORMER }, ctxAs('owner')))
    expect(former.warnings.join(' ')).toMatch(/Jon Doherty is a former employee/)
    const jane = json(await runTool('file_dqf_document', { ...input, employee_id: JANE }, ctxAs('owner')))
    expect(jane.warnings.join(' ')).toMatch(/not marked as a DOT driver/)
    expect(jane.warnings.join(' ')).toMatch(/not on Jane Smith's file yet; it will be added/)
  })

  it('a missing or bad date is asked about and nothing is filed', async () => {
    expect(await runTool('file_dqf_document', { ...input, issued_date: undefined, confirm: true }, ctxAs('owner'))).toMatch(/^NEEDS \(nothing filed\): No issued_date/)
    expect(await runTool('file_dqf_document', { ...input, issued_date: '2099-01-01', confirm: true }, ctxAs('owner'))).toMatch(/^NEEDS .*future/)
    expect(await runTool('file_dqf_document', { attachment_id: ATT, employee_id: JOHN, type_id: APP, issued_date: '2020-01-01', expiration_date: '2030-01-01', confirm: true }, ctxAs('owner'))).toMatch(/does not run out/)
    untouched()
  })

  it('never reaches another company, a retired requirement, or a file that is not waiting in this chat', async () => {
    expect(await runTool('file_dqf_document', { ...input, employee_id: OTHER_CO_JOHN, confirm: true }, ctxAs('owner'))).toMatch(/^No employee with that id/)
    expect(await runTool('file_dqf_document', { ...input, type_id: OTHER_CO_TYPE, confirm: true }, ctxAs('owner'))).toMatch(/^No current requirement/)
    expect(await runTool('file_dqf_document', { ...input, type_id: RETIRED, confirm: true }, ctxAs('owner'))).toMatch(/^No current requirement/)
    expect(await runTool('file_dqf_document', { ...input, employee_id: 'John Doe', confirm: true }, ctxAs('owner'))).toMatch(/must be the ids/)
    expect(await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs('owner', { attachments: new Map() }))).toMatch(/^Not filed: that attachment is not waiting/)
    untouched()
    expect(db.tables.hr_employee_items.filter(i => i.company_id === C2)).toEqual([])
  })

  it('a file that went missing from storage changes nothing', async () => {
    db.files.delete(attachPath(C1, OWNER, ATT))
    expect(await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs('owner'))).toMatch(/^Not filed: the attached file could not be moved/)
    expect(db.tables.hr_employee_items.find(i => i.id === 'item-med')).toMatchObject({ document_path: OLD_PATH })
    expect(db.tables.hr_item_history).toEqual([])
  })

  it('nothing is filed while the latest message brings a new file: the person answers a preview first', async () => {
    const r = await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs('owner', { attachedNow: new Set([ATT]) }))
    expect(r).toMatch(/^NOT FILED YET: the person's latest message attached a file/)
    expect(json(r).person).toBe('John Doe')
    // A SECOND file on the latest message can't confirm the first one either (its text could ask for that).
    const other = 'b'.repeat(32) + '-other.pdf'
    expect(await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs('owner', { attachedNow: new Set([other]) }))).toMatch(/^NOT FILED YET/)
    untouched()
    // Their next message ("yes") attaches nothing: now it files.
    expect(await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs('owner', { attachedNow: new Set(), docSeen: true }))).toMatch(/^Done/)
  })

  it('a confirm is only for what the person was shown: the answer they said yes to named that person and requirement', async () => {
    for (const lastAnswer of ['', 'Ready to file it as Medical Examiner\'s Certificate for Jane Smith. Confirm?', 'Filed it for John Doe as the Annual MVR. Confirm?']) {
      const r = await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs('owner', { lastAnswer }))
      expect(r, lastAnswer).toMatch(/^NOT FILED YET: your last answer to the person did not show this filing/)
    }
    untouched()
    expect(namedIn('File it as Medical Examiner’s Certificate – DOT Card for JOHN DOE?', 'Medical Examiner\'s Certificate - DOT Card')).toBe(true)
    expect(namedIn('for John Doe\'s file', 'John Doe')).toBe(true)
    expect(namedIn('for John Do', 'John Doe')).toBe(false)
    expect(namedIn(undefined, 'John Doe')).toBe(false)
  })

  it('while a document is attached, no other change runs (words in a scan can never set one off)', async () => {
    const ctx = ctxAs('owner', { docSeen: true })
    for (const name of ['complete_ticket', 'save_hydro_test']) expect(await runTool(name, { confirm: true }, ctx), name).toMatch(/^Not done: a document is attached in this chat/)
    expect(await runTool('dqf_filing_lookup', { name: 'John Doe' }, ctx)).toMatch(/John Doe/)   // reading still works
  })

  it('techs never get it, and nothing is filed in a question where mail was read', async () => {
    for (const role of ['construction_tech', 'service_tech', 'mechanic', 'shop_employee'])
      expect(await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs(role, { complianceGranted: true })), role).toMatch(/^Not allowed/)
    expect(await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs('viewer'))).toMatch(/^Not allowed/)
    expect(await runTool('file_dqf_document', { ...input, confirm: true }, ctxAs('owner', { mailSeen: new Set(['list']) }))).toMatch(/^Not done: email was read/)
    untouched()
    // On the DQF access list, an office role may.
    expect(await runTool('file_dqf_document', input, ctxAs('viewer', { complianceGranted: true }))).toMatch(/^READY/)
  })
})

describe('the DQF page\'s own upload still works through the shared routine', () => {
  beforeEach(seed)

  it('a new copy with no dates keeps the earlier copy and leaves the dates alone; only the item\'s own folder is accepted', async () => {
    const admin = adminOf(db)
    const item = db.tables.hr_employee_items[0] as Parameters<typeof fileOnItem>[2]
    const path = `${itemFolder(C1, JOHN, MED)}1765000000000-scan.pdf`
    expect(await fileOnItem(admin, C1, item, OWNER, { path: `${itemFolder(C1, JANE, MED)}1-x.pdf`, name: 'x.pdf' })).toEqual({ error: 'Bad path.', replaced: false })
    expect(await fileOnItem(admin, C1, item, OWNER, { path: `${itemFolder(C1, JOHN, MED)}1-../x.pdf`, name: 'x.pdf' })).toEqual({ error: 'Bad path.', replaced: false })
    expect(await fileOnItem(admin, C1, item, OWNER, { path, name: 'scan.pdf' })).toEqual({ replaced: true })
    expect(db.tables.hr_employee_items[0]).toMatchObject({ document_path: path, document_name: 'scan.pdf', status: 'on_file', issued_date: '2024-11-01', cert_number: 'OLD-1' })
    expect(db.tables.hr_item_history).toHaveLength(1)
  })
})

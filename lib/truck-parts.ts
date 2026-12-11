/**
 * Truck parts by person (Trae, 12/11/26: "I want the truck parts report in rpintel - and if there are parts that cannot be
 * read or theres an issue I want a way for her to be able to see that and fix them by looking at ticket").
 *
 * Pure rules, shared by the report page (/reports/truck-parts) and the ticket page. Data comes from every ticket emailed
 * into rpinvoicing (svc_work_order_documents; forwarded copies left out) and its part lines (SQL ticket_part_lines, which
 * attaches the parts-list match). Same rules as the 12/10/26 spreadsheet:
 * - WHO: the person whose own mailbox emailed the ticket in. Tickets the office forwarded go by the truck number (the
 *   person who sends most tickets with that truck), then by the name on the ticket. A person set by hand wins.
 * - A blank quantity counts as 1. Wire / pipe is in feet, so pieces mix feet and each.
 * - Value = quantity x the parts list's sell price; a line with no price is left out of the dollars.
 */

export const TRUCK_PARTS_ROLES: readonly string[] = [
  'owner', 'manager', 'shop_manager', 'construction_manager', 'construction_admin', 'parts_manager', 'office_staff',
]
export const canSeeTruckParts = (role: string | null | undefined) => !!role && TRUCK_PARTS_ROLES.includes(role)

/** Shared mailboxes: a ticket from one of these was forwarded by the office, so the sender is not the tech. */
export const OFFICE_MAILBOXES: readonly string[] = [
  'rpinvoicing@gmail.com', 'receipts.rp@gmail.com', 'rptrucklog@gmail.com', 'const.log.rp@gmail.com',
  'const.receipt.rp@gmail.com', 'const.inv.rp@gmail.com', 'econstruction.rp@gmail.com',
]

export type Person = { key: string; name: string; emails: string[] }
export type How = 'set' | 'own' | 'truck' | 'name' | 'none'
export const HOW_LABEL: Record<How, string> = {
  set: 'Set by hand',
  own: 'Emailed in from their own mailbox',
  truck: 'Office forward - matched by truck',
  name: 'Office forward - name on the ticket',
  none: 'Office forward - could not tell who',
}
export const NOBODY = 'none'

export type ReportDoc = {
  id: string
  sender: string | null
  sender_email: string | null
  received_at: string
  work_date: string | null
  site: string | null
  wo: string | null
  truck: string | null
  technician: string | null
  extract_status: string | null
  unread_pages: number
  parts_person: string | null
  parts_checked_at: string | null
  parts_edited_at?: string | null
}

export type ReportLine = {
  doc_id: string
  line_no: number
  qty: number | null
  description: string | null
  part_number: string | null
  source: string | null
  part_id: string | null
  cat_part_number: string | null
  cat_description: string | null
  sell_price: number | null
}

export const normName = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
/** A truck number as written, tidied ("oo-15" = OO15). Shown on the report. */
export const cleanTruck = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
/** For matching: a doubled letter is the same truck written short (EE5 = E5, OO15 = O15). */
export const normTruck = (s: string | null | undefined) => cleanTruck(s).replace(/^([A-Z])\1(?=\d)/, '$1')
/** The name box holds a truck number ("G7", "EE5") instead of a name. */
const looksLikeTruck = (s: string | null | undefined) => /^[A-Za-z]{1,2}-?\d{1,3}$/.test((s ?? '').trim())
const localPart = (e: string) => e.toLowerCase().split('@')[0]
export const isOfficeMailbox = (email: string | null | undefined) => OFFICE_MAILBOXES.includes((email ?? '').toLowerCase().trim())

/** A person from a typed or handwritten name: whole name, then last name + first letter, then a first name or initials that fit one person only. */
export function personByName(text: string | null | undefined, people: Person[]): Person | null {
  const t = normName(text)
  if (!t) return null
  const words = t.split(' ')
  const exact = people.filter(p => normName(p.name) === t)
  if (exact.length === 1) return exact[0]
  const inside = people.filter(p => { const n = normName(p.name); return n.includes(' ') && ` ${t} `.includes(` ${n} `) })
  if (inside.length === 1) return inside[0]
  const lastFirst = people.filter(p => {
    const n = normName(p.name).split(' ')
    if (n.length < 2) return false
    const first = n[0], last = n[n.length - 1]
    // "C Davis" / "Cory D": the last name with the first letter of the first, or the first name with the start of the last.
    return (words.includes(last) && words.some(w => w !== last && w[0] === first[0]))
      || (words.includes(first) && words.some(w => w !== first && last.startsWith(w)))
  })
  if (lastFirst.length === 1) return lastFirst[0]
  if (words.length === 1) {
    const w = words[0]
    const byFirst = people.filter(p => normName(p.name).split(' ')[0] === w)
    if (byFirst.length === 1 && w.length >= 3) return byFirst[0]
    const raw = (text ?? '').trim()
    if (/^[A-Za-z]{2,3}$/.test(raw)) {
      const byInitials = people.filter(p => normName(p.name).split(' ').map(x => x[0]).join('') === w)
      if (byInitials.length === 1) return byInitials[0]
      // Three letters with a middle initial ("JCM", "SAM"): the first and last letters.
      if (w.length === 3) {
        const firstLast = people.filter(p => { const n = normName(p.name).split(' '); return n.length >= 2 && n[0][0] === w[0] && n[n.length - 1][0] === w[2] })
        if (firstLast.length === 1) return firstLast[0]
      }
    }
  }
  return null
}

/** The person whose own mailbox this is, by the whole address, then the part before the @ (dmoore.rp@icloud.com). */
export function personByEmail(email: string | null | undefined, people: Person[]): Person | null {
  const e = (email ?? '').toLowerCase().trim()
  if (!e || isOfficeMailbox(e)) return null
  const whole = people.find(p => p.emails.includes(e))
  if (whole) return whole
  const lp = localPart(e)
  return lp.length >= 4 ? people.find(p => p.emails.some(x => localPart(x) === lp)) ?? null : null
}

/** The person a ticket was sent in by, when it came from their own mailbox (not an office forward). */
export function ownSender(d: Pick<ReportDoc, 'sender' | 'sender_email'>, people: Person[]): Person | null {
  if (isOfficeMailbox(d.sender_email)) return null
  const byMail = personByEmail(d.sender_email, people)
  if (byMail) return byMail
  const byName = personByName(d.sender, people)
  if (byName) return byName
  const name = (d.sender ?? '').trim()
  return name && !name.includes('@') ? { key: `n:${normName(name)}`, name, emails: [] } : null
}

/** Truck -> person, learned from the tickets people send from their own mailbox: the one who sends most with it (2+ tickets, 60%+). */
export function truckOwners(docs: Pick<ReportDoc, 'sender' | 'sender_email' | 'truck'>[], people: Person[]): Map<string, Person> {
  const counts = new Map<string, Map<string, { p: Person; n: number }>>()
  for (const d of docs) {
    const t = normTruck(d.truck)
    if (!t) continue
    const p = ownSender(d, people)
    if (!p) continue
    const m = counts.get(t) ?? new Map()
    const c = m.get(p.key) ?? { p, n: 0 }
    c.n++
    m.set(p.key, c)
    counts.set(t, m)
  }
  const out = new Map<string, Person>()
  for (const [t, m] of counts) {
    const all = [...m.values()].sort((a, b) => b.n - a.n)
    const total = all.reduce((s, c) => s + c.n, 0)
    if (all[0].n >= 2 && all[0].n / total >= 0.6) out.set(t, all[0].p)
  }
  return out
}

export type Who = { person: Person | null; how: How; truck?: string }

/** Whose parts a ticket counts against. */
export function whoSent(d: ReportDoc, people: Person[], trucks: Map<string, Person>, ticketPeople?: Person[]): Who {
  if (d.parts_person) {
    const p = people.find(x => x.key === d.parts_person)
    if (p) return { person: p, how: 'set' }
  }
  const own = ownSender(d, people)
  if (own) return { person: own, how: 'own' }
  const t = normTruck(d.truck)
  if (t && trucks.has(t)) return { person: trucks.get(t)!, how: 'truck', truck: cleanTruck(d.truck) }
  const inName = looksLikeTruck(d.technician) ? normTruck(d.technician) : ''
  if (inName && trucks.has(inName)) return { person: trucks.get(inName)!, how: 'truck', truck: cleanTruck(d.technician) }
  // Initials and first names only among people who turn tickets in, so a handwritten "CD" is not matched to someone in the office.
  const byName = personByName(d.technician, ticketPeople?.length ? ticketPeople : people) ?? personByName(d.technician, people)
  if (byName) return { person: byName, how: 'name' }
  // A clean first and last name of someone with no login (a new hire): counted under that name, as the spreadsheet did.
  const written = (d.technician ?? '').trim()
  if (/^[A-Z][a-z]+ [A-Z][a-z'-]+$/.test(written)) return { person: { key: `n:${normName(written)}`, name: written, emails: [] }, how: 'name' }
  return { person: null, how: 'none' }
}

/** Measured in feet (wire, pipe, tubing): a big quantity is normal. */
export const LENGTH_ITEM = /\b(wire|cable|pipe|piping|tubing|tube|conduit|hose|rebar|ft|feet|foot|thhn|twisted|strand|rope|chain|tape|line)\b|'/i

export type Issue = 'not_read' | 'pages_unread' | 'unclear' | 'no_qty' | 'big_qty' | 'pn_not_found' | 'no_pn' | 'who'
export const ISSUE_LABEL: Record<Issue, string> = {
  not_read: 'Ticket was not read',
  pages_unread: 'Some pages were not read',
  unclear: 'Reader could not make it out',
  no_qty: 'No quantity written',
  big_qty: 'Quantity looks wrong',
  pn_not_found: 'Part # not in the parts list',
  no_pn: 'No part # (not priced)',
  who: 'Could not tell whose',
}
/** The order the Needs fixing chips are shown in; `no_pn` is the long tail (gloves, brackets) and is kept apart. */
export const ISSUE_ORDER: Issue[] = ['not_read', 'pages_unread', 'unclear', 'no_qty', 'big_qty', 'pn_not_found', 'who', 'no_pn']

export function lineIssues(l: Pick<ReportLine, 'qty' | 'description' | 'part_number' | 'part_id'>): Issue[] {
  const out: Issue[] = []
  const text = `${l.description ?? ''} ${l.part_number ?? ''}`
  if (/\?|illegib|unreadable|unclear|can'?t read|cannot read|not legible/i.test(text)) out.push('unclear')
  if (l.qty == null) out.push('no_qty')
  else if ((l.qty >= 50 && !LENGTH_ITEM.test(l.description ?? '')) || l.qty >= 2000 || l.qty <= 0) out.push('big_qty')
  if (!l.part_id) out.push(l.part_number ? 'pn_not_found' : 'no_pn')
  return out
}

/** Just emailed in and still in the reader's queue (it reads them within minutes): not a problem yet. */
export const WAIT_HOURS = 24
export function waitingToBeRead(d: Pick<ReportDoc, 'extract_status' | 'received_at'>, now = Date.now()) {
  return ['new', 'pending', 'reading'].includes(d.extract_status ?? '') && now - new Date(d.received_at).getTime() < WAIT_HOURS * 3600_000
}

export function docIssues(d: Pick<ReportDoc, 'extract_status' | 'unread_pages' | 'received_at'>, now = Date.now()): Issue[] {
  const out: Issue[] = []
  if (waitingToBeRead(d, now)) return out
  if (d.extract_status && d.extract_status !== 'done') out.push('not_read')
  if (d.unread_pages > 0) out.push('pages_unread')
  return out
}

export type Row = {
  doc: ReportDoc
  who: Who
  day: string
  lines: (ReportLine & { issues: Issue[]; pieces: number; value: number | null })[]
  issues: Issue[]
}

export type PersonTotal = {
  key: string
  name: string
  tickets: number
  withParts: number
  lines: number
  different: number
  pieces: number
  priced: number
  value: number
  trucks: string[]
  problems: number
}

export type TruckPartsReport = {
  rows: Row[]
  /** Tickets sent in twice (same person, day, work order or site and parts): counted once, left out of rows. */
  doubles: number
  people: PersonTotal[]
  issueCounts: Record<Issue, number>
  totals: { tickets: number; withParts: number; lines: number; priced: number; value: number; problemTickets: number }
  byHow: Record<How, number>
}

/** Eastern day a ticket counts on: the work date written on it, else the day it was emailed. */
export const dayOf = (d: Pick<ReportDoc, 'work_date' | 'received_at'>) =>
  d.work_date ?? new Date(d.received_at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

export function buildTruckPartsReport(args: {
  docs: ReportDoc[]
  lines: ReportLine[]
  people: Person[]
  from?: string | null
  to?: string | null
  now?: number
}): TruckPartsReport {
  const now = args.now ?? Date.now()
  const { docs, lines, people } = args
  const trucks = truckOwners(docs, people)
  const senders = new Map<string, Person>()
  for (const d of docs) { const p = ownSender(d, people); if (p) senders.set(p.key, p) }
  const ticketPeople = [...senders.values()]

  const byDoc = new Map<string, ReportLine[]>()
  for (const l of lines) { const a = byDoc.get(l.doc_id) ?? []; a.push(l); byDoc.set(l.doc_id, a) }

  const rows: Row[] = []
  for (const d of docs) {
    const day = dayOf(d)
    if (args.from && day < args.from) continue
    if (args.to && day > args.to) continue
    const who = whoSent(d, people, trucks, ticketPeople)
    const checked = !!d.parts_checked_at
    const ls = (byDoc.get(d.id) ?? []).sort((a, b) => a.line_no - b.line_no).map(l => {
      const pieces = l.qty != null && l.qty > 0 ? l.qty : 1
      return { ...l, pieces, value: l.sell_price != null ? round2(pieces * l.sell_price) : null, issues: checked ? [] : lineIssues(l) }
    })
    const issues = new Set<Issue>(docIssues(d, now))
    for (const l of ls) for (const i of l.issues) issues.add(i)
    if (!who.person && !waitingToBeRead(d, now)) issues.add('who')
    rows.push({ doc: d, who, day, lines: ls, issues: ISSUE_ORDER.filter(i => issues.has(i)) })
  }
  // The same ticket emailed in twice (the tech sends it, then the office forwards it with the same subject, which the
  // forwarded-copy check misses) is counted once: same person, same day, same work order or site, and the same parts.
  // Kept: the copy fixed by hand (its fixer saw the scan, so the other copies go), else the first received. A copy with
  // no part lines adds nothing and goes too; a copy with different parts stays (a second ticket that day).
  const groups = new Map<string, Row[]>()
  for (const r of rows) {
    const where = normTruck(r.doc.wo) || normTruck(r.doc.site)
    if (!r.who.person || !where) continue
    const k = `${r.who.person.key}|${r.day}|${where}`
    const g = groups.get(k) ?? []
    g.push(r)
    groups.set(k, g)
  }
  const sig = (r: Row) => r.lines.map(l => `${l.qty ?? 1}|${normTruck(l.part_number) || normName(l.description)}`).sort().join('~')
  const fixed = (r: Row) => !!(r.doc.parts_edited_at || r.doc.parts_checked_at)
  const drop = new Set<Row>()
  for (const g of groups.values()) {
    if (g.length < 2) continue
    const keep = [...g].sort((a, b) => Number(fixed(b)) - Number(fixed(a)) || a.doc.received_at.localeCompare(b.doc.received_at))[0]
    const keepSig = sig(keep)
    for (const r of g) if (r !== keep && (fixed(keep) || !r.lines.length || sig(r) === keepSig)) drop.add(r)
  }
  const doubles = drop.size
  if (doubles) rows.splice(0, rows.length, ...rows.filter(r => !drop.has(r)))
  rows.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.doc.received_at.localeCompare(a.doc.received_at)))

  const totals = new Map<string, PersonTotal & { parts: Set<string>; truckCounts: Map<string, number> }>()
  const issueCounts = Object.fromEntries(ISSUE_ORDER.map(i => [i, 0])) as Record<Issue, number>
  const byHow = { set: 0, own: 0, truck: 0, name: 0, none: 0 } as Record<How, number>
  let withParts = 0, lineCount = 0, priced = 0, value = 0, problemTickets = 0
  for (const r of rows) {
    byHow[r.who.how]++
    for (const i of r.issues) issueCounts[i]++
    if (r.issues.some(i => i !== 'no_pn')) problemTickets++
    const key = r.who.person?.key ?? NOBODY
    const t = totals.get(key) ?? {
      key, name: r.who.person?.name ?? 'Not identified', tickets: 0, withParts: 0, lines: 0, different: 0, pieces: 0,
      priced: 0, value: 0, trucks: [], problems: 0, parts: new Set<string>(), truckCounts: new Map<string, number>(),
    }
    t.tickets++
    if (r.lines.length) { t.withParts++; withParts++ }
    if (r.issues.some(i => i !== 'no_pn')) t.problems++
    const tr = cleanTruck(r.doc.truck)
    if (tr) t.truckCounts.set(tr, (t.truckCounts.get(tr) ?? 0) + 1)
    for (const l of r.lines) {
      t.lines++; lineCount++
      t.pieces += l.pieces
      t.parts.add(l.part_id ?? (l.part_number ? `pn:${normTruck(l.part_number)}` : `d:${normName(l.description)}`))
      if (l.value != null) { t.priced++; t.value += l.value; priced++; value += l.value }
    }
    totals.set(key, t)
  }
  const peopleOut: PersonTotal[] = [...totals.values()].map(({ parts, truckCounts, ...t }) => ({
    ...t,
    different: parts.size,
    pieces: round2(t.pieces),
    value: round2(t.value),
    trucks: [...truckCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k),
  })).sort((a, b) => (a.key === NOBODY ? 1 : b.key === NOBODY ? -1 : b.lines - a.lines || a.name.localeCompare(b.name)))

  return {
    rows, doubles, people: peopleOut, issueCounts, byHow,
    totals: { tickets: rows.length, withParts, lines: lineCount, priced, value: round2(value), problemTickets },
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100

export const money = (n: number | null | undefined) =>
  n == null ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })

/** A typed date (YYYY-MM-DD) or nothing. */
export const cleanDay = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null)

/** Lines a person may save on a ticket: tidy what the browser sent, never trust it. */
export type PartInput = { qty: number | null; description: string; part_number: string | null; source: string | null; part_id: string | null }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SOURCES = ['front', 'back', 'tag', 'packing_list', 'office']
export function cleanPartInputs(raw: unknown): PartInput[] | null {
  if (!Array.isArray(raw) || raw.length > 200) return null
  const out: PartInput[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') return null
    const o = r as Record<string, unknown>
    const qty = typeof o.qty === 'number' && Number.isFinite(o.qty) && o.qty > 0 && o.qty < 100000 ? Math.round(o.qty * 100) / 100 : null
    const description = typeof o.description === 'string' ? o.description.replace(/\s+/g, ' ').trim().slice(0, 300) : ''
    const pn = typeof o.part_number === 'string' ? o.part_number.trim().slice(0, 80) : ''
    const source = typeof o.source === 'string' && SOURCES.includes(o.source) ? o.source : 'office'
    const part_id = typeof o.part_id === 'string' && UUID.test(o.part_id) ? o.part_id.toLowerCase() : null
    if (!description && !pn) continue
    out.push({ qty, description, part_number: pn || null, source, part_id })
  }
  return out
}

export const RANGES = [
  { key: 'all', label: 'Everything' },
  { key: '30', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
  { key: 'last', label: 'Last month' },
] as const

/** The days a range covers (Eastern, both ends included). Typed from / to win over the buttons. */
export function rangeFor(choice: string | null | undefined, fromRaw: string | null | undefined, toRaw: string | null | undefined, today: string) {
  const from = cleanDay(fromRaw), to = cleanDay(toRaw)
  if (from || to) return { key: 'custom', from, to }
  const [y, m] = today.split('-').map(Number)
  const pad = (n: number) => String(n).padStart(2, '0')
  if (choice === '30') {
    const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 29)
    return { key: '30', from: d.toISOString().slice(0, 10), to: today }
  }
  if (choice === 'month') return { key: 'month', from: `${y}-${pad(m)}-01`, to: today }
  if (choice === 'last') {
    const ly = m === 1 ? y - 1 : y, lm = m === 1 ? 12 : m - 1
    const last = new Date(Date.UTC(ly, lm, 0)).getUTCDate()
    return { key: 'last', from: `${ly}-${pad(lm)}-01`, to: `${ly}-${pad(lm)}-${pad(last)}` }
  }
  return { key: 'all', from: null, to: null }
}

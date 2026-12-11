import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { type Person, type ReportDoc, type ReportLine, buildTruckPartsReport, normName } from '@/lib/truck-parts'

type Admin = ReturnType<typeof createAdminClient>
const PAGE = 1000

/** Everyone a ticket can count against: logins (by email) and dispatch technicians who have no login. Key p:<id> / t:<id>. */
export async function loadPeople(admin: Admin, companyId: string): Promise<Person[]> {
  const [{ data: profiles }, { data: techs }] = await Promise.all([
    admin.from('profiles').select('id, full_name, email').eq('company_id', companyId),
    admin.from('svc_technicians').select('id, full_name, profile_id, personal_email').eq('company_id', companyId),
  ])
  const people: Person[] = []
  const byName = new Map<string, Person>()
  for (const p of profiles ?? []) {
    if (!p.full_name) continue
    const person = { key: `p:${p.id}`, name: p.full_name, emails: p.email ? [String(p.email).toLowerCase()] : [] }
    people.push(person)
    byName.set(normName(p.full_name), person)
  }
  for (const t of techs ?? []) {
    if (!t.full_name || t.profile_id) continue
    const same = byName.get(normName(t.full_name))
    if (same) continue
    const person = { key: `t:${t.id}`, name: t.full_name, emails: t.personal_email ? [String(t.personal_email).toLowerCase()] : [] }
    people.push(person)
    byName.set(normName(t.full_name), person)
  }
  return people.sort((a, b) => a.name.localeCompare(b.name))
}

const DOC_SELECT =
  'id, sender, sender_email, received_at, work_date, ticket_site, ticket_wo_number, truck, technician, extract_status, parts_person, parts_checked_at, parts_edited_at, unread:extracted->unread_pages, svc_work_orders(site_number, portal_wo_number), con_jobs(site_number, job_number)'

type DocRow = {
  id: string; sender: string | null; sender_email: string | null; received_at: string; work_date: string | null
  ticket_site: string | null; ticket_wo_number: string | null; truck: string | null; technician: string | null
  extract_status: string | null; parts_person: string | null; parts_checked_at: string | null; parts_edited_at: string | null; unread: unknown
  svc_work_orders: { site_number: string | null; portal_wo_number: string | null } | null
  con_jobs: { site_number: string | null; job_number: string | null } | null
}

export function toReportDoc(r: DocRow): ReportDoc {
  return {
    id: r.id, sender: r.sender, sender_email: r.sender_email, received_at: r.received_at, work_date: r.work_date,
    site: r.svc_work_orders?.site_number ?? r.con_jobs?.site_number ?? r.ticket_site,
    wo: r.svc_work_orders?.portal_wo_number ?? r.ticket_wo_number ?? r.con_jobs?.job_number ?? null,
    truck: r.truck, technician: r.technician, extract_status: r.extract_status,
    unread_pages: Array.isArray(r.unread) ? r.unread.length : 0,
    parts_person: r.parts_person, parts_checked_at: r.parts_checked_at, parts_edited_at: r.parts_edited_at,
  }
}

async function allDocs(admin: Admin, companyId: string): Promise<ReportDoc[]> {
  const out: ReportDoc[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin.from('svc_work_order_documents').select(DOC_SELECT)
      .eq('company_id', companyId).is('duplicate_of', null).order('id').range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    out.push(...((data ?? []) as unknown as DocRow[]).map(toReportDoc))
    if (!data || data.length < PAGE) break
  }
  return out
}

export async function partLines(admin: Admin, companyId: string, docId?: string): Promise<ReportLine[]> {
  const out: ReportLine[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin.rpc('ticket_part_lines', { p_company: companyId, p_doc: docId ?? null }).range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as ReportLine[]
    out.push(...rows.map(l => ({ ...l, qty: l.qty == null ? null : Number(l.qty), sell_price: l.sell_price == null ? null : Number(l.sell_price) })))
    if (rows.length < PAGE) break
  }
  return out
}

export async function loadTruckPartsReport(companyId: string, range: { from?: string | null; to?: string | null }) {
  const admin = createAdminClient()
  const [people, docs, lines] = await Promise.all([loadPeople(admin, companyId), allDocs(admin, companyId), partLines(admin, companyId)])
  return { report: buildTruckPartsReport({ docs, lines, people, ...range }), people }
}

/** One ticket's part lines and whose they are, for the ticket page (the truck rule needs the other tickets sent with that truck). */
export async function loadTicketParts(companyId: string, docId: string) {
  const admin = createAdminClient()
  const { data: row } = await admin.from('svc_work_order_documents').select(DOC_SELECT).eq('id', docId).eq('company_id', companyId).maybeSingle()
  if (!row) return null
  const doc = toReportDoc(row as unknown as DocRow)
  const [people, lines, sameTruck] = await Promise.all([
    loadPeople(admin, companyId),
    partLines(admin, companyId, docId),
    doc.truck
      ? admin.from('svc_work_order_documents').select('sender, sender_email, truck').eq('company_id', companyId).is('duplicate_of', null).ilike('truck', doc.truck.replace(/[%_,()]/g, '')).limit(1000)
      : Promise.resolve({ data: [] as { sender: string | null; sender_email: string | null; truck: string | null }[] }),
  ])
  const others = ((sameTruck.data ?? []) as { sender: string | null; sender_email: string | null; truck: string | null }[])
    .map((o, i) => ({ ...doc, id: `other-${i}`, wo: null, site: null, parts_person: null, sender: o.sender, sender_email: o.sender_email, truck: o.truck }))
  const report = buildTruckPartsReport({ docs: [doc, ...others], lines, people })
  const mine = report.rows.find(r => r.doc.id === docId)!
  return { row: mine, people }
}

// Check the truck parts report against the live tickets: npx tsx --env-file=.env.local scripts/truck-parts-report.mts
import { createClient } from '@supabase/supabase-js'
import { buildTruckPartsReport, normName, type Person, type ReportLine } from '../lib/truck-parts'
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const company = 'f3d06874-2e21-40f3-a7d0-a1d86bad02e7'
const t0 = Date.now()
const { data: profiles } = await admin.from('profiles').select('id, full_name, email').eq('company_id', company)
const { data: techs } = await admin.from('svc_technicians').select('id, full_name, profile_id, personal_email').eq('company_id', company)
const people: Person[] = []; const names = new Set<string>()
for (const p of profiles ?? []) if (p.full_name) { people.push({ key: `p:${p.id}`, name: p.full_name, emails: p.email ? [p.email.toLowerCase()] : [] }); names.add(normName(p.full_name)) }
for (const t of techs ?? []) if (t.full_name && !t.profile_id && !names.has(normName(t.full_name))) { people.push({ key: `t:${t.id}`, name: t.full_name, emails: [] }); names.add(normName(t.full_name)) }
const docs: any[] = []
for (let f = 0; ; f += 1000) {
  const { data, error } = await admin.from('svc_work_order_documents').select('id, sender, sender_email, received_at, work_date, ticket_site, ticket_wo_number, truck, technician, extract_status, parts_person, parts_checked_at, unread:extracted->unread_pages, svc_work_orders(site_number, portal_wo_number), con_jobs(site_number, job_number)').eq('company_id', company).is('duplicate_of', null).order('id').range(f, f + 999)
  if (error) throw error
  docs.push(...data!.map((r: any) => ({ ...r, site: r.svc_work_orders?.site_number ?? r.con_jobs?.site_number ?? r.ticket_site, wo: r.svc_work_orders?.portal_wo_number ?? r.ticket_wo_number ?? null, unread_pages: Array.isArray(r.unread) ? r.unread.length : 0 })))
  if (data!.length < 1000) break
}
const lines: ReportLine[] = []
for (let f = 0; ; f += 1000) {
  const { data, error } = await admin.rpc('ticket_part_lines', { p_company: company, p_doc: null }).range(f, f + 999)
  if (error) throw error
  lines.push(...(data as any[]).map(l => ({ ...l, qty: l.qty == null ? null : Number(l.qty), sell_price: l.sell_price == null ? null : Number(l.sell_price) })))
  if (data!.length < 1000) break
}
const t1 = Date.now()
const r = buildTruckPartsReport({ docs, lines, people })
console.log('load ms', t1 - t0, 'build ms', Date.now() - t1)
console.log(r.totals, r.byHow)
console.log(r.issueCounts)
for (const p of r.people.slice(0, 12)) console.log(p.name.padEnd(22), p.tickets, p.withParts, p.lines, p.priced, Math.round(p.value), p.trucks.join(','), p.problems)
console.log('...', r.people.length, 'people; last:', r.people.at(-1))
if (process.argv.includes('--who')) {
  const c = new Map<string, number>()
  for (const row of r.rows) if (row.who.how === 'none') { const k = `${row.doc.sender_email} | ${row.doc.technician} | ${row.doc.truck}`; c.set(k, (c.get(k) ?? 0) + 1) }
  console.log([...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40))
}
if (process.argv.includes('--doubles')) {
  const kept = new Set(r.rows.map(x => x.doc.id))
  const gone = docs.filter(d => !kept.has(d.id))
  console.log('sent twice, counted once:', r.doubles, 'not in rows:', gone.length)
  for (const d of gone.slice(0, 15)) console.log(d.received_at?.slice(0, 10), d.work_date, d.sender_email, d.wo, d.site, d.technician)
}

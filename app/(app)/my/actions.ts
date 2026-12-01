'use server'

import { canAssignPlate, hidesPricing, mayPriceQuoteLine, VENDOR_QUOTE_CATEGORIES } from '@/lib/role-access'
import { canReadConstruction } from '@/lib/construction'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { applyQuoteLinePrice } from '@/lib/quote-line-price'
import { buildOrderDraft, type OrderVendorKey } from '@/lib/order-email'
import { PLATE_PARTNERS } from '@/lib/my-plate'
import { PO_CONTACT_NAME } from '@/lib/demo'

const KINDS = new Set(['quote', 'price', 'order', 'bid', 'survey', 'followup', 'admin'])

/**
 * Who is acting. Everyone signed in has a plate and may work their own rows. `construction: true` is for the
 * quote / price / order / partner-plate actions, which stay with the Construction roles.
 */
async function me(opts: { construction?: boolean } = {}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, email, role, full_name, is_active').eq('id', user.id).single()
  if (!profile || profile.is_active === false) throw new Error('No profile')
  const con = canReadConstruction(profile)
  if (opts.construction && !con) throw new Error('No access')
  return { admin, id: profile.id as string, company_id: profile.company_id as string, email: (profile.email as string | null)?.toLowerCase() ?? '', role: profile.role as string, name: (profile.full_name as string | null) ?? '', con }
}

function today() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) }
function str(v: FormDataEntryValue | null) { const s = (v as string | null)?.trim(); return s || null }

/** Only my own row can change. */
async function mine(admin: ReturnType<typeof createAdminClient>, id: string, owner: string) {
  const { data } = await admin.from('con_tasks').select('id').eq('id', id).eq('owner_id', owner).maybeSingle()
  if (!data) throw new Error('Not your task')
}

export async function addTask(formData: FormData): Promise<void> {
  const { admin, id, company_id, role, name, con } = await me()
  const title = str(formData.get('title'))
  if (!title) return
  // Quote / price / order rows and the signal links (action, source_key) belong to the Construction roles; everyone else adds plain to-dos.
  const kind = con ? str(formData.get('kind')) ?? 'followup' : 'followup'
  const priority = Number(formData.get('priority') ?? 2)
  const source_key = con ? str(formData.get('source_key')) : null
  let action: Record<string, unknown> | null = null
  if (con) { try { const raw = str(formData.get('action')); action = raw ? JSON.parse(raw) : null } catch { action = null } }

  // "For:" puts the task on someone else's plate. Owners, managers and admins only (PLATE_ASSIGN_ROLES); the person must
  // be an active login in this company. Who assigned it rides in `action` (handed_from is reserved for plate-to-plate moves).
  let owner_id = id
  const forId = str(formData.get('for'))
  if (forId && forId !== id) {
    if (!canAssignPlate(role)) throw new Error('Only owners and managers can assign to someone else')
    const { data: target } = await admin.from('profiles').select('id').eq('id', forId).eq('company_id', company_id).eq('is_active', true).maybeSingle()
    if (!target) throw new Error('That person is not an active login')
    owner_id = target.id as string
    action = { ...(action ?? {}), assigned_by: id, assigned_by_name: name, assigned_at: new Date().toISOString() }
  }
  const row = {
    company_id, owner_id, title, detail: str(formData.get('detail')), kind: KINDS.has(kind) ? kind : 'followup',
    site_number: str(formData.get('site_number')), due_date: str(formData.get('due_date')),
    priority: [1, 2, 3].includes(priority) ? priority : 2, source: source_key ? 'signal' : 'manual', source_key, action,
    quote_id: (action?.quote_id as string | undefined) ?? null, job_id: (action?.job_id as string | undefined) ?? null,
  }
  const q = source_key
    ? admin.from('con_tasks').upsert(row, { onConflict: 'company_id,owner_id,source_key' })
    : admin.from('con_tasks').insert(row)
  const { error } = await q
  if (error) throw new Error(error.message)
  revalidatePath('/my')
}

export async function completeTask(id: string): Promise<void> {
  const { admin, id: owner } = await me(); await mine(admin, id, owner)
  await admin.from('con_tasks').update({ status: 'done', done_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

/** Bulk check-off: every ticked row (checkbox name "ids") that belongs to the signed-in user goes to done. */
export async function completeTasks(formData: FormData): Promise<void> {
  const { admin, id: owner } = await me()
  const ids = formData.getAll('ids').map(String).filter(Boolean)
  if (!ids.length) return
  const now = new Date().toISOString()
  await admin.from('con_tasks').update({ status: 'done', done_at: now, updated_at: now }).in('id', ids).eq('owner_id', owner)
  revalidatePath('/my')
}

export async function reopenTask(id: string): Promise<void> {
  const { admin, id: owner } = await me(); await mine(admin, id, owner)
  // Reopening takes the answer back too (a wrong tap on Yes / No must not reach the morning job routine).
  const { data: row } = await admin.from('con_tasks').select('detail, answer').eq('id', id).single()
  const undo = row?.answer
    ? { answer: null, answered_at: null, detail: (row.detail ?? '').split('\n').filter((l: string, i: number, all: string[]) => !(i === all.length - 1 && /^Answer \(\d{4}-\d{2}-\d{2}\): /.test(l))).join('\n') || null }
    : {}
  await admin.from('con_tasks').update({ ...undo, status: 'open', done_at: null, waiting_on: null, waiting_since: null, snoozed_until: null, updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

export async function dropTask(id: string): Promise<void> {
  const { admin, id: owner } = await me(); await mine(admin, id, owner)
  await admin.from('con_tasks').update({ status: 'dropped', updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

/** Hand it to someone: the row moves to "Waiting on" with their name and today's date. */
export async function waitTask(id: string, formData: FormData): Promise<void> {
  const { admin, id: owner } = await me(); await mine(admin, id, owner)
  const who = str(formData.get('who'))
  if (!who) return
  await admin.from('con_tasks').update({ status: 'waiting', waiting_on: who, waiting_since: today(), updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

export async function snoozeTask(id: string, formData: FormData): Promise<void> {
  const { admin, id: owner } = await me(); await mine(admin, id, owner)
  const days = Number(formData.get('days') ?? 1)
  const d = new Date(today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + (days > 0 ? days : 1))
  await admin.from('con_tasks').update({ snoozed_until: d.toISOString().slice(0, 10), updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

export async function setPriority(id: string, formData: FormData): Promise<void> {
  const { admin, id: owner } = await me(); await mine(admin, id, owner)
  const p = Number(formData.get('priority'))
  if (![1, 2, 3].includes(p)) return
  await admin.from('con_tasks').update({ priority: p, updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

export async function setDue(id: string, formData: FormData): Promise<void> {
  const { admin, id: owner } = await me(); await mine(admin, id, owner)
  await admin.from('con_tasks').update({ due_date: str(formData.get('due_date')), updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

/** My note: where I am with it. Saving an empty box clears the note. The card stays open. */
export async function saveNote(id: string, formData: FormData): Promise<void> {
  const { admin, id: owner } = await me(); await mine(admin, id, owner)
  const note = str(formData.get('note'))
  const now = new Date().toISOString()
  const { error } = await admin.from('con_tasks').update({ my_note: note, my_note_at: note ? now : null, updated_at: now }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/my')
}

// ── plate partner: "that's Starsky's" ─────────────────────────────────────────

async function partnerId(admin: ReturnType<typeof createAdminClient>, email: string, company_id: string) {
  const partnerEmail = PLATE_PARTNERS[email]
  if (!partnerEmail) throw new Error('No plate partner is set up for you')
  const { data } = await admin.from('profiles').select('id').eq('company_id', company_id).eq('email', partnerEmail).maybeSingle()
  if (!data) throw new Error('Plate partner has no login yet')
  return data.id as string
}

/**
 * "Assign to:" dropdown: this row is theirs, not mine. It moves to their plate as it is; handed_from remembers the pick.
 * Today the only name on the list is the plate partner; the list grows as more people come into the app.
 */
export async function assignTask(id: string, formData: FormData): Promise<void> {
  const { admin, id: owner, company_id, email } = await me({ construction: true }); await mine(admin, id, owner)
  const to = str(formData.get('to'))
  if (!to) return
  const partner = await partnerId(admin, email, company_id)
  if (to !== partner) throw new Error('That person is not on the assign list yet')
  const now = new Date().toISOString()
  const { error } = await admin.from('con_tasks').update({ owner_id: to, handed_from: owner, handed_at: now, snoozed_until: null, updated_at: now }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/my')
}

/** From the partner's plate: "Mine" pulls a row back to me, "Done" closes it for them (Starsky is not in the app yet). */
export async function takeFromPartner(id: string): Promise<void> {
  const { admin, id: owner, company_id, email } = await me({ construction: true })
  const partner = await partnerId(admin, email, company_id); await mine(admin, id, partner)
  const now = new Date().toISOString()
  const { error } = await admin.from('con_tasks').update({ owner_id: owner, handed_from: partner, handed_at: now, updated_at: now }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/my')
}

export async function completePartnerTask(id: string): Promise<void> {
  const { admin, company_id, email } = await me({ construction: true })
  const partner = await partnerId(admin, email, company_id); await mine(admin, id, partner)
  const now = new Date().toISOString()
  await admin.from('con_tasks').update({ status: 'done', done_at: now, updated_at: now }).eq('id', id)
  revalidatePath('/my')
}

// ── resolvers: handle the need from the row itself ───────────────────────────

async function myTask(id: string) {
  const { admin, id: owner, company_id, role, name } = await me({ construction: true })
  const { data } = await admin.from('con_tasks').select('*').eq('id', id).eq('owner_id', owner).maybeSingle()
  if (!data) throw new Error('Not your task')
  return { admin, owner, company_id, role, name, task: data as { id: string; title: string; detail: string | null; action: Record<string, unknown> | null; quote_id: string | null; job_id: string | null; site_number: string | null } }
}

/** Type the answer, close the row. The answer stays on the row and in the detail. */
export async function answerTask(id: string, formData: FormData): Promise<void> {
  const { admin, task } = await myTask(id)
  const answer = str(formData.get('answer'))
  if (!answer) return
  await admin.from('con_tasks').update({ answer, answered_at: new Date().toISOString(), status: 'done', done_at: new Date().toISOString(), detail: [task.detail, `Answer (${today()}): ${answer}`].filter(Boolean).join('\n'), updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

/** Price a quote line from the row: writes the line, re-runs the REV19 math, optionally saves the rate to the catalog, closes the task. */
export async function resolvePriceLine(id: string, formData: FormData): Promise<void> {
  const { admin, company_id, task, role, name } = await myTask(id)
  const a = (task.action ?? {}) as { type?: string; quote_id?: string; line_id?: string }
  if (a.type !== 'quote_line_price' || !a.quote_id || !a.line_id) throw new Error('This row has no quote line to price')
  // The line must be on one of the company's own quotes. A role that does not see prices may only put a vendor's number
  // on a concrete, equipment or subcontractor line that is still waiting for one, on a quote that is still a draft.
  const { data: line } = await admin.from('con_quote_line_items').select('id, category, price_flag, con_quotes!inner(company_id, status)').eq('id', a.line_id).eq('quote_id', a.quote_id).eq('con_quotes.company_id', company_id).maybeSingle()
  if (!line) throw new Error('That quote line is not there any more')
  const limited = hidesPricing(role)
  if (limited) {
    const q = line.con_quotes as unknown as { status: string }
    if (!mayPriceQuoteLine(role, line.category) || line.price_flag !== 'price_needed' || q.status !== 'draft') throw new Error('Pricing this quote line is not part of your login')
  }
  const unitCost = Number(String(formData.get('unit_cost') ?? '').replace(/[$,]/g, ''))
  if (!isFinite(unitCost) || unitCost <= 0) return
  const unit = str(formData.get('unit')) ?? 'each'
  const who = limited ? name : str(formData.get('who')) ?? 'Trae'
  const note = `${who} ${today()}: $${unitCost.toFixed(2)} per ${unit}${str(formData.get('note')) ? ` · ${str(formData.get('note'))}` : ''}`
  // A role that does not see prices never writes the parts catalog: its number goes on this one quote line only.
  const addToCatalog = !limited && formData.get('add_to_catalog') === 'on'
  const partNumber = str(formData.get('part_number'))
  const catalogDesc = str(formData.get('catalog_description'))
  const category = limited ? Number(line.category) : Number(formData.get('category') ?? 9)
  const r = await applyQuoteLinePrice(admin, {
    companyId: company_id, quoteId: a.quote_id, lineId: a.line_id, unitCost, note,
    catalog: addToCatalog && partNumber ? { partNumber: partNumber.toUpperCase(), description: (catalogDesc ?? partNumber).toUpperCase(), category: [5, 9, 10, 11, 12].includes(category) ? category : 9, subcategory: `EQUIPMENT - PER ${unit.toUpperCase()}`, uom: 'EA', itemType: category === 10 ? 'disposables' : 'equipment' } : null,
  })
  const answer = `$${unitCost.toFixed(2)} per ${unit}${addToCatalog && partNumber ? ` · saved to catalog as ${partNumber.toUpperCase()}` : ''}${hidesPricing(role) ? '' : ` · quote now $${r.final_total.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}`
  await admin.from('con_tasks').update({ answer, answered_at: new Date().toISOString(), status: 'done', done_at: new Date().toISOString(), detail: [task.detail, `Answer (${today()}): ${answer}`].filter(Boolean).join('\n'), updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my'); revalidatePath(`/billing/quotes/${a.quote_id}`)
}

/** Build the order email in Trae's voice and keep it on the row (he sends it; the app never sends mail). */
export async function draftOrderEmail(id: string, formData: FormData): Promise<void> {
  const { admin, task } = await myTask(id)
  const a = (task.action ?? {}) as Record<string, unknown>
  const vendor = (str(formData.get('vendor')) ?? (a.vendor as string) ?? 'icon') as OrderVendorKey
  const draft = buildOrderDraft({
    vendor, to: str(formData.get('to')), site: str(formData.get('site')) ?? task.site_number ?? '', siteName: str(formData.get('site_name')), address: str(formData.get('address')),
    workOrder: str(formData.get('work_order')), takeoff: str(formData.get('takeoff')), items: str(formData.get('items')) ?? '', note: str(formData.get('note')), askPo: formData.get('ask_po') !== 'off',
  })
  const action = { ...a, type: 'order_email', vendor, draft, draft_status: 'drafted', drafted_at: new Date().toISOString(), site_name: str(formData.get('site_name')), address: str(formData.get('address')), work_order: str(formData.get('work_order')), takeoff: str(formData.get('takeoff')), items: str(formData.get('items')) }
  await admin.from('con_tasks').update({ action, updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

/** He sent it: the row waits on Shannon's PO# first (no vendor ships without one), then on the vendor. */
export async function markOrderSent(id: string, formData: FormData): Promise<void> {
  const { admin, task } = await myTask(id)
  const a = (task.action ?? {}) as Record<string, unknown>
  const who = str(formData.get('who')) ?? `${PO_CONTACT_NAME} (PO#)`
  await admin.from('con_tasks').update({ action: { ...a, draft_status: 'sent', sent_at: new Date().toISOString() }, status: 'waiting', waiting_on: who, waiting_since: today(), updated_at: new Date().toISOString() }).eq('id', id)
  revalidatePath('/my')
}

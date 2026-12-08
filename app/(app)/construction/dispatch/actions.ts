'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canWriteConstruction } from '@/lib/construction'
import { DISPATCH_CC_ROLES, DISPATCH_COPY_TO, REPORT_TIMES, isCurrent, siteKey, type Dispatch, type DispatchPerson } from '@/lib/crew-dispatch'
import { sendDayCopy, sendDispatch } from '@/lib/crew-dispatch-send'

export type DispatchState = { error?: string; ok?: string } | null

const PAGE = '/construction/dispatch'
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

async function me() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const admin = createAdminClient()
  const { data } = await admin.from('profiles').select('id, company_id, role, email').eq('id', user.id).single()
  if (!data || !canWriteConstruction(data)) return null
  const { data: block } = await admin.from('profile_module_blocks').select('module').eq('profile_id', user.id).eq('module', 'construction').maybeSingle()
  return block ? null : data
}

const text = (v: FormDataEntryValue | null, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

function list(v: FormDataEntryValue | null): string[] {
  try {
    const a = JSON.parse(typeof v === 'string' ? v : '[]')
    return Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === 'string').map(x => x.trim().slice(0, 120)).filter(Boolean))].slice(0, 60) : []
  } catch { return [] }
}

type Admin = ReturnType<typeof createAdminClient>

/** The people who may be put on a crew: active logins + the extra names on the dispatch list. Keyed by the picker's value. */
async function peopleByKey(admin: Admin, companyId: string): Promise<Map<string, DispatchPerson>> {
  const [{ data: profiles }, { data: extra }] = await Promise.all([
    admin.from('profiles').select('id, full_name, email').eq('company_id', companyId).eq('is_active', true),
    admin.from('con_dispatch_options').select('id, label, detail').eq('company_id', companyId).eq('kind', 'person').eq('is_active', true),
  ])
  const out = new Map<string, DispatchPerson>()
  for (const p of profiles ?? []) out.set(`p:${p.id}`, { name: p.full_name ?? p.email ?? 'Unnamed', email: p.email ?? null, profile_id: p.id })
  for (const o of extra ?? []) out.set(`x:${o.id}`, { name: o.label, email: o.detail ?? null, profile_id: null })
  return out
}

async function rememberOptions(admin: Admin, companyId: string, kind: 'equipment' | 'tool', labels: string[]) {
  if (!labels.length) return
  await admin.from('con_dispatch_options').upsert(labels.map(label => ({ company_id: companyId, kind, label, sort_order: 999 })), { onConflict: 'company_id,kind,label', ignoreDuplicates: true })
}

async function loadOne(admin: Admin, companyId: string, id: string): Promise<Dispatch | null> {
  const { data } = await admin.from('con_dispatches').select('*').eq('id', id).eq('company_id', companyId).maybeSingle()
  return (data as Dispatch | null) ?? null
}

/** Save one crew card. `intent=send` saves and then dispatches it. */
export async function saveDispatch(id: string | null, _state: DispatchState, formData: FormData): Promise<DispatchState> {
  const who = await me()
  if (!who) return { error: 'You do not have permission to dispatch crews.' }
  const admin = createAdminClient()

  const dispatch_date = text(formData.get('dispatch_date'), 10)
  if (!DATE_RE.test(dispatch_date)) return { error: 'Pick a date.' }
  const site_number = text(formData.get('site_number'), 80)
  if (!site_number) return { error: 'Type the site number (or Shop).' }

  const people = await peopleByKey(admin, who.company_id)
  const lead = people.get(text(formData.get('lead'), 60)) ?? null
  const crew = list(formData.get('crew')).map(k => people.get(k)).filter((p): p is DispatchPerson => !!p)
  // CC: only active office / manager logins, looked up here so a made-up value cannot add an address.
  const ccIds = list(formData.get('cc')).filter(k => k.startsWith('p:')).map(k => k.slice(2))
  const { data: ccRows } = ccIds.length
    ? await admin.from('profiles').select('id, full_name, email').eq('company_id', who.company_id).eq('is_active', true).in('role', [...DISPATCH_CC_ROLES]).in('id', ccIds)
    : { data: [] }
  const cc: DispatchPerson[] = (ccRows ?? []).filter(p => p.email && p.email.toLowerCase() !== DISPATCH_COPY_TO)
    .map(p => ({ name: p.full_name ?? p.email ?? 'Unnamed', email: p.email ?? null, profile_id: p.id }))
  const equipment = list(formData.get('equipment'))
  const tools = list(formData.get('tools'))
  const report_time = text(formData.get('report_time'), 5)

  // Tie it to the site's open job when there is exactly one, so the job page can show who was sent.
  const { data: jobs } = await admin.from('con_jobs').select('id, site_number').eq('company_id', who.company_id).neq('stage', 'complete').ilike('site_number', `%${site_number.replace(/[%_]/g, '')}%`).limit(20)
  const same = (jobs ?? []).filter(j => siteKey(j.site_number) === siteKey(site_number))

  const fields = {
    dispatch_date, site_number,
    job_id: same.length === 1 ? same[0].id : null,
    report_time: (REPORT_TIMES as readonly string[]).includes(report_time) ? report_time : null,
    lead, crew, cc, equipment, tools,
    instructions: text(formData.get('instructions')) || null,
    goals: text(formData.get('goals')) || null,
    foreman_reminder: formData.get('foreman_reminder') === 'on',
    updated_at: new Date().toISOString(),
  }

  let rowId = id
  if (id) {
    const { error } = await admin.from('con_dispatches').update(fields).eq('id', id).eq('company_id', who.company_id)
    if (error) return { error: error.message }
  } else {
    const { data, error } = await admin.from('con_dispatches').insert({ ...fields, company_id: who.company_id, created_by: who.id, sort_order: Math.floor(Date.now() / 1000) % 1_000_000 }).select('id').single()
    if (error) return { error: error.message }
    rowId = data.id
  }
  await Promise.all([rememberOptions(admin, who.company_id, 'equipment', equipment), rememberOptions(admin, who.company_id, 'tool', tools)])

  let ok = 'Saved.'
  if (formData.get('intent') === 'send' && rowId) {
    const d = await loadOne(admin, who.company_id, rowId)
    if (!d) return { error: 'That crew was not found.' }
    const r = await sendDispatch(admin, d, who)
    if (r.error) return { error: r.error }
    await sendDayCopy(admin, who.company_id, dispatch_date)
    ok = `Dispatched to ${r.told} ${r.told === 1 ? 'person' : 'people'}${r.copied ? `, ${r.copied} copied` : ''}.`
  }
  revalidatePath(PAGE)
  return { ok }
}

export async function deleteDispatch(id: string): Promise<void> {
  const who = await me()
  if (!who) return
  await createAdminClient().from('con_dispatches').delete().eq('id', id).eq('company_id', who.company_id)
  revalidatePath(PAGE)
}

/** Start a day from another day's crews. Nothing is sent: the copies wait as drafts. */
export async function copyDay(from: string, to: string): Promise<DispatchState> {
  const who = await me()
  if (!who) return { error: 'You do not have permission to dispatch crews.' }
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || from === to) return { error: 'Pick two different days.' }
  const admin = createAdminClient()
  const { data: rows } = await admin.from('con_dispatches').select('*').eq('company_id', who.company_id).eq('dispatch_date', from).order('sort_order')
  if (!rows?.length) return { error: 'Nothing to copy from that day.' }
  const now = new Date().toISOString()
  const { error } = await admin.from('con_dispatches').insert((rows as Dispatch[]).map((r, i) => ({
    company_id: who.company_id, dispatch_date: to, site_number: r.site_number, job_id: r.job_id, report_time: r.report_time,
    lead: r.lead, crew: r.crew, cc: r.cc ?? [], equipment: r.equipment, tools: r.tools, instructions: r.instructions, goals: r.goals,
    foreman_reminder: r.foreman_reminder, sort_order: i, created_by: who.id, updated_at: now,
  })))
  if (error) return { error: error.message }
  revalidatePath(PAGE)
  return { ok: `Copied ${rows.length} ${rows.length === 1 ? 'crew' : 'crews'}. Check them, then dispatch.` }
}

/** Dispatch every crew of the day that has not gone out, or changed since it did. */
export async function sendDay(date: string): Promise<DispatchState> {
  const who = await me()
  if (!who) return { error: 'You do not have permission to dispatch crews.' }
  if (!DATE_RE.test(date)) return { error: 'Pick a date.' }
  const admin = createAdminClient()
  const { data: rows } = await admin.from('con_dispatches').select('*').eq('company_id', who.company_id).eq('dispatch_date', date).order('sort_order')
  const due = ((rows ?? []) as Dispatch[]).filter(r => !isCurrent(r))
  if (!due.length) return { ok: 'Every crew for this day has already been dispatched.' }
  let sent = 0
  const problems: string[] = []
  for (const d of due) {
    const r = await sendDispatch(admin, d, who)
    if (r.error) problems.push(`${d.site_number}: ${r.error}`)
    else sent++
  }
  if (sent) await sendDayCopy(admin, who.company_id, date)
  revalidatePath(PAGE)
  if (problems.length) return { error: `${sent} dispatched. Not sent: ${problems.join(' ')}` }
  return { ok: `${sent} ${sent === 1 ? 'crew' : 'crews'} dispatched.` }
}

/** Someone with no login yet (a new hire): add them to the pick list so they can be put on a crew and emailed. */
export async function addDispatchPerson(_state: DispatchState, formData: FormData): Promise<DispatchState> {
  const who = await me()
  if (!who) return { error: 'You do not have permission to dispatch crews.' }
  const name = text(formData.get('name'), 80)
  const email = text(formData.get('email'), 120).toLowerCase()
  if (!name) return { error: 'Type the name.' }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'That email address does not look right.' }
  const { error } = await createAdminClient().from('con_dispatch_options').upsert({ company_id: who.company_id, kind: 'person', label: name, detail: email || null, is_active: true }, { onConflict: 'company_id,kind,label' })
  if (error) return { error: error.message }
  revalidatePath(PAGE)
  return { ok: `${name} added.` }
}

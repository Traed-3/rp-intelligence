// Filing a document the person attached in the chat into DQF & Certs (area `compliance`, write right needed: canFileDqf).
//   dqf_filing_lookup   — reads only: the attachments waiting in this chat, the employees a printed name (or license #)
//                         could be, every requirement on file, and one person's items as they stand.
//   file_dqf_document   — previews, then (confirm:true) files it exactly as the DQF page would: the file moves into the
//                         item's folder in hr-compliance, the item is marked on file with the dates, and what was on the
//                         item before is kept as an earlier copy (lib/compliance-files.ts, the page's own routine).
// Personal records: nothing about a document's text or numbers is logged, and a license number is only ever compared,
// never sent back. Every query filters on company_id.

import { revalidatePath } from 'next/cache'
import { HR_BUCKET, effectiveExpiration, fmtDate, isRequiredFor, todayET, type Employee, type RequirementType } from '@/lib/compliance'
import { loadFiles } from '@/lib/compliance-data'
import { ensureItem, fileOnItem, holdsSomething, newItemPath } from '@/lib/compliance-files'
import { canFileDqf } from '../access'
import { type AssistantCtx, type ToolDef, out, str } from '../types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const employeeHref = (id: string) => `/compliance/employees/${id}`

// ── Names ────────────────────────────────────────────────────
const SKIP = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'mr', 'mrs', 'ms', 'dr'])
/** The words of a name, lower case, without suffixes or single initials. "DOE, JOHN A. JR" -> ["doe", "john"]. */
export const nameWords = (s: string) => s.toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/['-]/g, '').split(/\s+/).filter(w => w.length > 1 && !SKIP.has(w))
const wordFits = (a: string, b: string) => a === b || (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a)))

/**
 * How well a printed name fits an employee on file: 'strong' = their last name AND one of their given names (first,
 * middle, or a nickname in quotes, or a short form of one) are both in the printed name; 'partial' = some word fits;
 * null = none. Order of the words does not matter ("DOE, JOHN" fits John Doe; "LEWIS, DREW MICHAEL" fits
 * Andrew "Drew" Lewis). Words in brackets on file are a note, not part of the name.
 */
export function nameFit(printed: string, onFile: string): 'strong' | 'partial' | null {
  const p = nameWords(printed), f = nameWords(onFile.replace(/\([^)]*\)/g, ' '))
  if (!p.length || !f.length) return null
  const has = (w: string) => p.some(x => wordFits(x, w))
  const last = f[f.length - 1], given = f.slice(0, -1)
  if (given.length && has(last) && given.some(has)) return 'strong'
  return f.some(has) ? 'partial' : null
}

/** Was this name (a person or a requirement) written in that text? Letters and digits only, so punctuation and quotes don't matter. */
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
export const namedIn = (text: string | undefined, name: string) => !!text && squash(name).length > 0 && squash(text).includes(squash(name))

const normLicense = (s: unknown) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')

// ── Dates ────────────────────────────────────────────────────
/** A real calendar date written YYYY-MM-DD, else null. */
export function realDate(v: unknown): string | null {
  const s = String(v ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const d = new Date(s + 'T12:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null
}

type Checked = { issued: string | null; expires: string | null; errors: string[] }
/** The dates the model read off the document, checked. A bad date is an error to ask about, never a guess. */
export function checkDates(input: Record<string, unknown>, type: Pick<RequirementType, 'expires' | 'renewal_months'>, today = todayET()): Checked {
  const errors: string[] = []
  const rawIssued = input.issued_date, rawExp = input.expiration_date
  const issued = rawIssued ? realDate(rawIssued) : null
  const expires = rawExp ? realDate(rawExp) : null
  if (rawIssued && !issued) errors.push('issued_date must be a real date written YYYY-MM-DD.')
  if (rawExp && !expires) errors.push('expiration_date must be a real date written YYYY-MM-DD.')
  if (issued && issued > today) errors.push(`issued_date ${issued} is in the future. Check the date on the document.`)
  if (issued && issued < '1960-01-01') errors.push(`issued_date ${issued} is too far back. Check the date on the document.`)
  if (issued && expires && expires < issued) errors.push('expiration_date is before issued_date. Check both dates on the document.')
  if (expires && expires > `${Number(today.slice(0, 4)) + 15}${today.slice(4)}`) errors.push(`expiration_date ${expires} is more than 15 years away. Check the date on the document.`)
  if (!issued && !errors.length && input.no_issued_date !== true)
    errors.push('No issued_date. Ask the person for the date on the document (the exam / test / review / issue date). If the document truly has none and the person says so, call again with no_issued_date: true.')
  if (type.expires && !expires && !(issued && type.renewal_months) && !errors.length)
    errors.push('This requirement runs out but there is no expiration date, and it has no set renewal period to work one out. Ask the person for the expiration date printed on it.')
  if (!type.expires && expires) errors.push('This requirement does not run out, so leave expiration_date out.')
  return { issued, expires, errors }
}

// ── Shared look-ups ──────────────────────────────────────────
const attachList = (ctx: AssistantCtx) => [...(ctx.attachments?.values() ?? [])].map(a => ({ attachment_id: a.id, file: a.name, kind: a.kind }))

const TYPE_COLS = 'id, name, category, applies_to, departments, expires, renewal_months, is_active'
type TypeRow = Pick<RequirementType, 'id' | 'name' | 'category' | 'applies_to' | 'departments' | 'expires' | 'renewal_months' | 'is_active'>
const APPLIES: Record<string, string> = { dot: 'every DOT driver', cdl: 'CDL drivers', all: 'every employee', optional: 'added to a person when they have it' }
const typeLine = (t: TypeRow) => ({
  type_id: t.id, requirement: t.name, kind: t.category, applies_to: APPLIES[t.applies_to] ?? t.applies_to,
  ...(t.expires ? { runs_out: t.renewal_months ? `yes; ${t.renewal_months} months after the issued date unless an expiry is printed` : 'yes; use the expiry printed on it' } : { runs_out: 'no' }),
})

const EMP_COLS = 'id, full_name, department, job_title, hire_date, is_dot_driver, is_cdl, is_active, license_number'
type EmpRow = Pick<Employee, 'id' | 'full_name' | 'department' | 'job_title' | 'hire_date' | 'is_dot_driver' | 'is_cdl' | 'is_active' | 'license_number'>
const empLine = (e: EmpRow) => ({ employee_id: e.id, name: e.full_name, department: e.department, job_title: e.job_title, dot_driver: e.is_dot_driver, ...(e.is_active ? {} : { former_employee: true }) })

export const mayFileDqf = (ctx: AssistantCtx) => canFileDqf(ctx)

export const dqfFileTools: ToolDef[] = [
  {
    name: 'dqf_filing_lookup', area: 'compliance', allowed: mayFileDqf,
    description: `For filing a document the person attached into DQF & Certs. Lists the attachments waiting in this chat, the employees the name printed on the document could be (pass it exactly as printed, e.g. "DOE, JOHN A"), every requirement (medical card, MVR, road test, annual review, certifications...) with its type_id, and, once one person is clear, that person's items as they stand now (status, dates, whether a copy is on file). If a driver's license number is printed, pass it too: it is only compared with the one on file (license_matches), never shown back. Reads only.`,
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'The person\'s name as printed on the document, or as the person said it.' },
        license_number: { type: 'string', description: 'Driver\'s license number printed on the document, if any. Only compared, never repeated.' },
        employee_id: { type: 'string', description: 'Once you know the person: their employee_id, to see their items.' },
      },
    },
    async run(input, ctx) {
      const a = ctx.admin
      const [{ data: emps }, { data: types }] = await Promise.all([
        a.from('hr_employees').select(EMP_COLS).eq('company_id', ctx.companyId).order('full_name').limit(500),
        a.from('hr_requirement_types').select(TYPE_COLS).eq('company_id', ctx.companyId).eq('is_active', true).order('sort_order').order('name'),
      ])
      const all = (emps ?? []) as EmpRow[]
      const name = str(input.name, 120), lic = normLicense(input.license_number)
      let people: (ReturnType<typeof empLine> & { fit?: string; license_matches?: boolean })[]
      if (name || lic.length >= 4) {
        people = all.map(e => {
          const fit = name ? nameFit(name, e.full_name) : null
          const license_matches = lic.length >= 4 && normLicense(e.license_number) === lic
          return { e, fit, license_matches }
        }).filter(x => x.fit || x.license_matches)
          .sort((x, y) => Number(y.license_matches) - Number(x.license_matches) || (x.fit === 'strong' ? 0 : 1) - (y.fit === 'strong' ? 0 : 1) || Number(y.e.is_active) - Number(x.e.is_active))
          .slice(0, 8).map(x => ({ ...empLine(x.e), ...(x.fit ? { fit: x.fit } : {}), ...(lic.length >= 4 ? { license_matches: x.license_matches } : {}) }))
      } else {
        people = all.filter(e => e.is_active).map(empLine)
      }

      // One person to show: the id asked for, else the only strong / license match among current employees.
      const askedId = str(input.employee_id, 40)
      const sure = people.filter(p => p.license_matches || p.fit === 'strong')
      const pick = UUID.test(askedId) ? all.find(e => e.id === askedId) : sure.length === 1 ? all.find(e => e.id === sure[0].employee_id) : undefined
      let file: unknown = undefined
      if (pick) {
        const { files } = await loadFiles(a, ctx.companyId, { employeeId: pick.id, includeInactive: true })
        const f = files[0]
        if (f) file = {
          employee_id: pick.id, name: pick.full_name, link: employeeHref(pick.id),
          items: f.rows.map(r => ({ type_id: r.type.id, requirement: r.type.name, required: r.required, status: r.health, issued: r.item?.issued_date ?? null, expires: r.exp, copy_on_file: !!r.item?.document_path })),
          note: 'Requirements not listed here can still be filed for this person; they are added to the file.',
        }
      }
      return out({
        attachments: attachList(ctx),
        ...(attachList(ctx).length ? {} : { no_attachments: 'No attached file is waiting in this chat. Ask the person to attach it (paperclip button, paste, or drag it into the chat).' }),
        people: people.slice(0, name || lic ? 8 : 80),
        ...(name && !people.length ? { no_match: `Nobody on file fits "${name}". Ask the person who it is for; they may need to be added on DQF & Certs → Add employee first.` } : {}),
        ...(file ? { file } : {}),
        requirements: ((types ?? []) as TypeRow[]).map(typeLine),
        next: 'If the person or the requirement is not certain, ask. Then call file_dqf_document WITHOUT confirm for the preview.',
      })
    },
  },
  {
    name: 'file_dqf_document', area: 'compliance', allowed: mayFileDqf, writes: true,
    description: `File a document the person attached into one employee's DQF & Certs item, the same way the DQF page's upload does: the file is stored on the item, the item is marked on file with the dates read off the document, and whatever was on the item before is kept as an earlier copy. Call once WITHOUT confirm to get the preview, show it to the person, and only after they say yes in their next message call again with exactly the same details and confirm:true. Dates as YYYY-MM-DD, exactly as printed (never guessed). When the requirement renews on a set schedule and no expiry is printed, leave expiration_date out (the app works it out from the issued date).`,
    input_schema: {
      type: 'object',
      properties: {
        attachment_id: { type: 'string', description: 'From the attached file\'s label or dqf_filing_lookup.' },
        employee_id: { type: 'string' },
        type_id: { type: 'string', description: 'The requirement, from dqf_filing_lookup.' },
        issued_date: { type: 'string', description: 'YYYY-MM-DD: exam date (medical card), date run (MVR), test date (road test), review date (annual review), issue date (certification).' },
        expiration_date: { type: 'string', description: 'YYYY-MM-DD, only when printed on the document.' },
        cert_number: { type: 'string', description: 'A certificate number printed on a certification, if the person wants it kept. Never a license or Social Security number.' },
        no_issued_date: { type: 'boolean', description: 'Only when the person said the document has no date.' },
        confirm: { type: 'boolean' },
      },
      required: ['attachment_id', 'employee_id', 'type_id'],
    },
    async run(input, ctx) {
      const a = ctx.admin
      const attId = str(input.attachment_id, 140)
      const att = ctx.attachments?.get(attId)
      if (!att) return 'Not filed: that attachment is not waiting in this chat (it may already be filed or removed, or be more than a day old). Ask the person to attach the document again.'
      const employeeId = str(input.employee_id, 40), typeId = str(input.type_id, 40)
      if (!UUID.test(employeeId) || !UUID.test(typeId)) return 'employee_id and type_id must be the ids from dqf_filing_lookup.'
      const [{ data: emp }, { data: type }] = await Promise.all([
        a.from('hr_employees').select(EMP_COLS).eq('id', employeeId).eq('company_id', ctx.companyId).maybeSingle(),
        a.from('hr_requirement_types').select(TYPE_COLS).eq('id', typeId).eq('company_id', ctx.companyId).maybeSingle(),
      ])
      if (!emp) return 'No employee with that id on file. Use dqf_filing_lookup.'
      if (!type || !type.is_active) return 'No current requirement with that id. Use dqf_filing_lookup.'
      const e = emp as EmpRow, t = type as TypeRow

      const cert = str(input.cert_number, 60) || null   // the new copy's own number; an old one stays with the earlier copy
      const d = checkDates(input, t)
      if (d.errors.length) return `NEEDS (nothing filed): ${d.errors.join(' ')}`

      const { data: current } = await a.from('hr_employee_items').select('*').eq('employee_id', employeeId).eq('type_id', typeId).eq('company_id', ctx.companyId).maybeSingle()
      const figured = !d.expires && t.expires ? effectiveExpiration({ issued_date: d.issued, expiration_date: null }, t) : null
      const runsOut = d.expires ?? figured
      const required = isRequiredFor(t, { ...e, department: e.department ?? 'construction' } as Pick<Employee, 'is_dot_driver' | 'is_cdl' | 'department' | 'hire_date'>)
      const warnings: string[] = []
      if (runsOut && runsOut < todayET()) warnings.push(`This document has already run out (${fmtDate(runsOut)}). Make sure it is the newest one.`)
      if (current?.issued_date && d.issued && d.issued < current.issued_date) warnings.push(`This is OLDER than the copy on file (issued ${fmtDate(current.issued_date)}). Filing it would put the older one in front. Make sure that is what they want.`)
      if (!e.is_active) warnings.push(`${e.full_name} is a former employee.`)
      if (t.category === 'dqf' && !e.is_dot_driver) warnings.push(`${e.full_name} is not marked as a DOT driver.`)
      if (!current && !required) warnings.push(`"${t.name}" is not on ${e.full_name}'s file yet; it will be added.`)

      const summary = {
        person: e.full_name, requirement: t.name, file: att.name,
        issued: d.issued ? fmtDate(d.issued) : 'no date (the person said there is none)',
        expires: d.expires ? fmtDate(d.expires) : figured ? `${fmtDate(figured)} (worked out: issued + ${t.renewal_months} months)` : t.expires ? '—' : 'does not run out',
        ...(cert ? { cert_number: 'will be kept on the item' } : {}),
        on_file_now: current && holdsSomething(current)
          ? { status: current.status, issued: fmtDate(current.issued_date), expires: fmtDate(current.expiration_date), copy: current.document_path ? 'a copy is on file' : 'no copy stored' }
          : 'nothing yet',
        earlier_copy: current && holdsSomething(current)
          ? 'What is on file now (its copy and dates) is kept as an earlier copy in the item\'s history, the same as a new upload on the page.'
          : 'Nothing is on file for this item, so nothing is replaced.',
        ...(warnings.length ? { warnings } : {}),
      }
      // Words inside a document must never file anything by themselves:
      //  - nothing is confirmed while the person's latest message brings a new file (they answer a preview first), and
      //  - the confirm must be for what they were shown: the answer they said yes to named this person and requirement.
      if (input.confirm === true && ctx.attachedNow?.size) {
        return `NOT FILED YET: the person's latest message attached a file, so nothing is filed in this question. Show them this preview and ask them to confirm; call again with confirm:true only after their yes in their next message.\n${out(summary)}`
      }
      if (input.confirm === true && !(namedIn(ctx.lastAnswer, e.full_name) && namedIn(ctx.lastAnswer, t.name))) {
        return `NOT FILED YET: your last answer to the person did not show this filing (it must name "${e.full_name}" and "${t.name}" as written here). Show them this preview and ask them to confirm; call again with confirm:true only after their yes in their next message.\n${out(summary)}`
      }
      if (input.confirm !== true) {
        return `READY (needs confirmation): file "${att.name}" as ${t.name} for ${e.full_name}. Show the person this in a few short lines, naming the person and the requirement exactly as written here (who, what, the dates, and what happens to what is on file now${warnings.length ? ', and every warning' : ''}) and ask them to confirm. Only after a yes in their next message, call file_dqf_document again with exactly the same details and confirm:true.\n${out(summary)}`
      }

      // ── File it: the page's own routine ──
      const item = await ensureItem(a, ctx.companyId, employeeId, typeId)
      if (!item) return 'Not filed: the employee or requirement could not be found. Nothing was changed.'
      const dest = newItemPath(ctx.companyId, employeeId, typeId, att.name)
      const store = a.storage.from(HR_BUCKET)
      const moved = await store.move(att.path, dest)
      if (moved.error) return 'Not filed: the attached file could not be moved into the employee\'s file (it may have been removed). Ask the person to attach it again. Nothing was changed.'
      const res = await fileOnItem(a, ctx.companyId, item, ctx.userId, {
        path: dest, name: att.name, dates: { issued_date: d.issued, expiration_date: d.expires, cert_number: cert },
      })
      if (res.error) {
        await store.move(dest, att.path)   // put the file back so it can be tried again
        return 'Not filed: saving the item failed. The attached file is still waiting; try again in a moment, or upload it on the item in DQF & Certs.'
      }
      ctx.attachments?.delete(att.id)
      try { revalidatePath(employeeHref(employeeId)); revalidatePath('/compliance'); revalidatePath('/compliance/audit') } catch { /* outside a request (tests) */ }
      ctx.cards.push({ kind: 'open', label: `Open ${e.full_name}'s file`, href: employeeHref(employeeId), note: t.name })
      return `Done: filed "${att.name}" as ${t.name} for ${e.full_name} (issued ${d.issued ? fmtDate(d.issued) : 'no date'}${runsOut ? `, runs out ${fmtDate(runsOut)}` : ''}).${res.replaced ? ' What was on file before is kept as an earlier copy.' : ''} An Open button for their file is under your answer.`
    },
  },
]

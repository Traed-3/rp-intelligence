// ============================================================
// DQF & Certs: putting a document on an employee's item. ONE path, used by the DQF page (app/(app)/compliance/actions.ts:
// prepareUpload / attachDocument / saveItem) and by RP Assist filing a document a person attached in the chat
// (lib/assistant/tools/dqf-file.ts), so both file it the same way:
//   - the item is found or created (ensureItem; employee and requirement must be the company's),
//   - the file lives at <company>/<employee>/<requirement>/<ms>-<name> in the private hr-compliance bucket,
//   - whatever was on the item before (copy, dates, cert #) is kept as an "earlier copy" in hr_item_history.
// Server only (takes the admin client); every query is filtered on company_id.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import type { EmployeeItem } from '@/lib/compliance'

type Admin = SupabaseClient
type Item = EmployeeItem & { company_id?: string }

/** The folder an item's files live in. */
export const itemFolder = (companyId: string, employeeId: string, typeId: string) => `${companyId}/${employeeId}/${typeId}/`

/** A file name safe for a storage path (what the page has always used). */
export const safeFileName = (name: string) => name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'document'

/** A new path for a file on this item: <folder><ms>-<safe name>. */
export const newItemPath = (companyId: string, employeeId: string, typeId: string, name: string, now = Date.now()) =>
  `${itemFolder(companyId, employeeId, typeId)}${now}-${safeFileName(name)}`

/** Only a path in this item's own folder, shaped like newItemPath makes it (no traversal, no other employee's files). */
export function isItemPath(path: string, companyId: string, item: Pick<EmployeeItem, 'employee_id' | 'type_id'>): boolean {
  const prefix = itemFolder(companyId, item.employee_id, item.type_id)
  const rest = path.slice(prefix.length)
  return path.startsWith(prefix) && /^\d+-[\w.\-]+$/.test(rest) && !rest.includes('..')
}

/** The employee's item for this requirement, created (missing) if it is not saved yet. Null if either is not the company's. */
export async function ensureItem(admin: Admin, companyId: string, employeeId: string, typeId: string): Promise<Item | null> {
  const { data: emp } = await admin.from('hr_employees').select('id').eq('id', employeeId).eq('company_id', companyId).maybeSingle()
  const { data: type } = await admin.from('hr_requirement_types').select('id').eq('id', typeId).eq('company_id', companyId).maybeSingle()
  if (!emp || !type) return null
  const { data: existing } = await admin.from('hr_employee_items').select('*').eq('employee_id', employeeId).eq('type_id', typeId).eq('company_id', companyId).maybeSingle()
  if (existing) return existing as Item
  const { data: created } = await admin.from('hr_employee_items')
    .insert({ company_id: companyId, employee_id: employeeId, type_id: typeId, status: 'missing' }).select('*').single()
  return (created as Item | null) ?? null
}

/** Keep what is on the item now (copy, dates, cert #) as an earlier copy. */
export async function keepEarlierCopy(admin: Admin, companyId: string, item: Item, actorId: string) {
  await admin.from('hr_item_history').insert({
    company_id: companyId, item_id: item.id, issued_date: item.issued_date, expiration_date: item.expiration_date,
    cert_number: item.cert_number, document_path: item.document_path, document_name: item.document_name, replaced_by: actorId,
  })
}

/** Does the item hold anything that filing a new document would replace? */
export const holdsSomething = (item: Pick<EmployeeItem, 'document_path' | 'issued_date' | 'expiration_date'>) =>
  !!(item.document_path || item.issued_date || item.expiration_date)

export type FileOnItem = {
  path: string
  name: string
  /**
   * The new dates read off the document (RP Assist). Left out (the page's upload button), only the copy changes:
   * the earlier copy is kept when there was one, and a missing item becomes on file.
   */
  dates?: { issued_date: string | null; expiration_date: string | null; cert_number?: string | null }
}

/** Point the item at an uploaded file. The path must already be one of this item's (isItemPath). */
export async function fileOnItem(admin: Admin, companyId: string, item: Item, actorId: string, f: FileOnItem): Promise<{ error?: string; replaced: boolean }> {
  if (!isItemPath(f.path, companyId, item)) return { error: 'Bad path.', replaced: false }
  const replaced = f.dates ? holdsSomething(item) : !!item.document_path
  if (replaced) await keepEarlierCopy(admin, companyId, item, actorId)
  const patch: Record<string, unknown> = { document_path: f.path, document_name: f.name.slice(0, 200) }
  if (f.dates) {
    Object.assign(patch, {
      status: 'on_file', issued_date: f.dates.issued_date, expiration_date: f.dates.expiration_date,
      ...(f.dates.cert_number !== undefined ? { cert_number: f.dates.cert_number } : {}),
      verified_by: actorId, verified_at: new Date().toISOString(),
    })
  } else {
    patch.status = item.status === 'missing' ? 'on_file' : item.status
  }
  const { error } = await admin.from('hr_employee_items').update(patch).eq('id', item.id).eq('company_id', companyId)
  return error ? { error: error.message, replaced } : { replaced }
}

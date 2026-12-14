'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canWriteConstruction } from '@/lib/construction'
import { geocodeVendor } from '@/lib/vendor-lookup'
import { parseAreaType } from '@/lib/vendor-area'
import { categoryOf, cleanWebVendors, findOnFile, webVendorNote, type WebVendor } from '@/lib/vendor-web-search'

export type SaveWebVendorResult = { ok: true; id: string; existed: boolean } | { ok: false; error: string }

/**
 * "Save to vendors" on a web search result (Vendors by Area). One click: the vendor goes into con_vendors under this
 * kind (concrete / disposal / vac truck) with its plant address placed on the map, and each person found goes in as a
 * sales rep. Only people who can edit vendors. What the browser sends is cleaned again; nothing is taken as typed.
 */
export async function saveWebVendor(rawType: string, raw: WebVendor, placeLabel: string): Promise<SaveWebVendorResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Not signed in.' }
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile || !canWriteConstruction(profile)) return { ok: false, error: 'You do not have permission to add vendors.' }

  const type = parseAreaType(rawType)
  const v = cleanWebVendors({ vendors: [raw] }, type).vendors[0]
  if (!v) return { ok: false, error: 'This one has no name to save.' }

  // Already on file at this place (a second press, or someone else saved it): hand back that one.
  const { data: rows } = await admin.from('con_vendors').select('id, name, city').eq('company_id', profile.company_id).limit(5000)
  const have = findOnFile(v, (rows ?? []) as { id: string; name: string; city: string | null }[])
  if (have?.samePlace) return { ok: true, id: have.id, existed: true }

  const where = { address: v.address || null, city: v.city || null, state: v.state || null, zip: v.zip || null }
  const spot = await geocodeVendor(where)
  const main = v.contacts[0]
  const { data: made, error } = await admin.from('con_vendors').insert({
    company_id: profile.company_id,
    name: v.name,
    category: categoryOf(type),
    subtype: v.subtype || null,
    contact_name: main ? [main.name, main.title].filter(Boolean).join(', ') : null,
    phone: v.phone || main?.phone || null,
    email: v.email || main?.email || null,
    ...where,
    lat: spot?.lat ?? null,
    lng: spot?.lng ?? null,
    notes: webVendorNote(v, String(placeLabel ?? '').slice(0, 160)),
    is_active: true,
  }).select('id').single()
  if (error || !made) return { ok: false, error: error?.message ?? 'Could not save.' }

  if (v.contacts.length) {
    await admin.from('con_vendor_reps').insert(v.contacts.map((c, i) => ({
      company_id: profile.company_id,
      vendor_id: made.id,
      name: c.name,
      title: c.title || null,
      phone: c.phone || null,
      email: c.email || null,
      note: v.source ? `From ${v.source}` : null,
      sort: i,
    })))
  }

  revalidatePath('/construction/vendors')
  revalidatePath('/construction/vendors/lookup')
  return { ok: true, id: made.id, existed: false }
}

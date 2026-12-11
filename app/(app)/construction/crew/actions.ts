'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canWriteConstruction } from '@/lib/construction'
import { siteKey } from '@/lib/crew-dispatch'

export type CrewState = { error?: string; ok?: string } | null

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

async function me() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const admin = createAdminClient()
  const { data } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!data || !canWriteConstruction(data)) return null
  const { data: block } = await admin.from('profile_module_blocks').select('module').eq('profile_id', user.id).eq('module', 'construction').maybeSingle()
  return block ? null : data
}

/**
 * Set or change who is on a site for one day (Trae, 12/8/26). `intent=reset` drops the change so the site goes back to
 * whatever the Master Schedule says. Saving with nobody ticked means "nobody on it".
 */
export async function setCrew(_state: CrewState, formData: FormData): Promise<CrewState> {
  const profile = await me()
  if (!profile) return { error: 'You do not have permission to change crews.' }

  const date = String(formData.get('date') ?? '')
  const site = String(formData.get('site_number') ?? '').trim().slice(0, 80)
  const key = siteKey(site)
  if (!DATE_RE.test(date)) return { error: 'Pick a day first.' }
  if (!key) return { error: 'Type the site or job number.' }

  const admin = createAdminClient()
  const done = () => {
    revalidatePath('/construction/crew')
    revalidatePath('/construction/schedule')
    revalidatePath('/calendar')
  }

  if (formData.get('intent') === 'reset') {
    const { error } = await admin.from('con_crew_assignments').delete().eq('company_id', profile.company_id).eq('work_date', date).eq('site_key', key)
    if (error) return { error: error.message }
    done()
    return { ok: 'Back to the Master Schedule.' }
  }

  // Only initials that belong to somebody on file, saved as their truck-log initials ("DL" -> "DML").
  const { data: people } = await admin.from('con_contacts').select('initials, alt_initials')
    .eq('company_id', profile.company_id).eq('kind', 'employee').eq('is_active', true).not('initials', 'is', null)
  const known = new Map<string, string>()
  for (const p of people ?? []) known.set(String(p.initials).toUpperCase(), String(p.initials).toUpperCase())
  for (const p of people ?? []) for (const a of (p.alt_initials as string[] | null) ?? []) if (!known.has(a.toUpperCase())) known.set(a.toUpperCase(), String(p.initials).toUpperCase())
  const crew = [...new Set(formData.getAll('crew').map(c => known.get(String(c).trim().toUpperCase())).filter((c): c is string => !!c))]

  // The job this site number belongs to, so the board can show its address and scope.
  let jobId = String(formData.get('job_id') ?? '') || null
  if (jobId) {
    const { data: own } = await admin.from('con_jobs').select('id').eq('id', jobId).eq('company_id', profile.company_id).maybeSingle()
    if (!own) jobId = null
  }
  if (!jobId) {
    const { data: jobs } = await admin.from('con_jobs').select('id, site_number, stage, created_at')
      .eq('company_id', profile.company_id).ilike('site_number', `%${site.replace(/[%_\\]/g, '')}%`).order('created_at', { ascending: false }).limit(50)
    const same = (jobs ?? []).filter(j => siteKey(j.site_number) === key)
    jobId = (same.find(j => j.stage !== 'complete') ?? same[0])?.id ?? null
  }

  const { error } = await admin.from('con_crew_assignments').upsert({
    company_id: profile.company_id, work_date: date, site_key: key, site_number: site, job_id: jobId,
    crew, updated_by: profile.id, updated_at: new Date().toISOString(),
  }, { onConflict: 'company_id,work_date,site_key' })
  if (error) return { error: error.message }
  done()
  return { ok: crew.length ? 'Crew saved.' : 'Nobody is on it now.' }
}

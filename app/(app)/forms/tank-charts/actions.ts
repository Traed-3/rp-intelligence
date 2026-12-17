'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canEditFieldSurveys } from '@/lib/field-surveys'
import { canReadConstruction } from '@/lib/construction'
import {
  type TankChartRow, type ChartHit, TANK_CHART_BUCKET, TANK_CHART_TABLE, CHART_SITE_TABLE, CHART_FILE_TYPES,
  chartNum, parseChartTable, inchesAt, chartSize, safeFileName, gal, inch, siteKey,
} from '@/lib/tank-charts'
import { linkChartToSite, linksForSite } from '@/lib/tank-chart-sites'
import { siteByNumber } from '@/lib/form-sites'

const BASE = '/forms/tank-charts'
const str = (v: FormDataEntryValue | null, max = 200) => { const s = (v as string | null)?.trim().slice(0, max); return s || null }

/** Signed-in person with Forms access. Everyone with Forms can look up and add charts. */
async function me() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in')
  const admin = createAdminClient()
  const { data: p } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!p || !canEditFieldSurveys(p)) throw new Error('No access to Forms')
  return { admin, p }
}
async function chartFor(id: string) {
  const { admin, p } = await me()
  const { data } = await admin.from(TANK_CHART_TABLE).select('*').eq('id', id).eq('company_id', p.company_id).maybeSingle()
  if (!data) throw new Error('Tank chart not found')
  return { admin, p, row: data as TankChartRow }
}

/** Step 1 of an upload: a one-time signed address so the file goes straight to storage (chart books are too big to post through the app). */
export async function prepareChartUpload(filename: string): Promise<{ path?: string; token?: string; error?: string }> {
  try {
    const { admin, p } = await me()
    if (!CHART_FILE_TYPES.test(filename)) return { error: `${filename}: a tank chart has to be a PDF or a picture (JPG, PNG, HEIC).` }
    const path = `${p.company_id}/tank-charts/${crypto.randomUUID()}/${safeFileName(filename)}`
    const { data, error } = await admin.storage.from(TANK_CHART_BUCKET).createSignedUploadUrl(path)
    if (error || !data) return { error: error?.message ?? 'Could not start the upload.' }
    return { path, token: data.token }
  } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
}

/**
 * Step 2: the file is in storage; put it in the library. It starts as one unread chart named after the file.
 * `link` (the droptube form's upload box) ties the new chart to that site and tank straight away.
 */
export async function addChartFile(path: string, filename: string, link?: { site?: string | null; tankLabel?: string | null }): Promise<{ id?: string; error?: string }> {
  try {
    const { admin, p } = await me()
    if (!path.startsWith(`${p.company_id}/tank-charts/`) || path.includes('..')) return { error: 'That file is not in the tank chart folder.' }
    const title = filename.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 120) || 'Tank chart'
    const { data, error } = await admin.from(TANK_CHART_TABLE).insert({ company_id: p.company_id, created_by: p.id, title, file_path: path, file_name: filename.slice(0, 160) }).select('id').single()
    if (error || !data) return { error: error?.message ?? 'Could not save the chart.' }
    if (link && siteKey(link.site)) {
      const hit = await siteByNumber(admin, p.company_id, String(link.site).trim())
      await linkChartToSite(admin, { companyId: p.company_id, chartId: data.id, site: hit?.site_number ?? link.site, tankLabel: link.tankLabel, source: 'upload', by: p.id })
    }
    revalidatePath(BASE)
    return { id: data.id }
  } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
}

export type SaveResult = { ok: boolean; error?: string; note?: string }

/** Save what a person typed on the chart's page. A table typed or pasted here replaces the one on file. */
export async function saveChart(id: string, _prev: SaveResult | null, formData: FormData): Promise<SaveResult> {
  try {
    const { admin, p, row } = await chartFor(id)
    const title = str(formData.get('title'), 120)
    if (!title) return { ok: false, error: 'Give the chart a name.' }
    const cap = str(formData.get('capacity_gallons'), 30), nom = str(formData.get('nominal_gallons'), 30), dia = str(formData.get('diameter_in'), 30), len = str(formData.get('length_in'), 30)
    for (const [label, v] of [['Max gallons', cap], ['Nominal gallons', nom], ['Diameter', dia], ['Length', len]] as const) if (v && chartNum(v) === null) return { ok: false, error: `${label}: "${v}" does not read as a number.` }
    const tableText = String(formData.get('table') ?? '')
    const { points, skipped } = parseChartTable(tableText)
    if (tableText.trim() && !points.length) return { ok: false, error: 'None of the chart lines read as inches and gallons. Put one mark per line, like "105 11,200".' }
    const changed = JSON.stringify(points) !== JSON.stringify(row.points ?? [])
    const { error } = await admin.from(TANK_CHART_TABLE).update({
      title, manufacturer: str(formData.get('manufacturer'), 80), capacity_gallons: chartNum(cap), nominal_gallons: chartNum(nom), diameter_in: chartNum(dia), length_in: chartNum(len),
      notes: str(formData.get('notes'), 1000), points, updated_at: new Date().toISOString(),
      ...(row.file_path ? { file_is_chart: formData.get('file_not_chart') !== 'on' } : {}),
      ...(changed ? { read_status: points.length ? 'manual' : row.file_path ? 'unread' : 'manual', read_note: null } : {}),
    }).eq('id', id).eq('company_id', p.company_id)
    if (error) return { ok: false, error: error.message }
    revalidatePath(BASE); revalidatePath(`${BASE}/${id}`)
    return { ok: true, note: skipped ? `${skipped} line${skipped === 1 ? '' : 's'} did not read as inches and gallons and ${skipped === 1 ? 'was' : 'were'} left out.` : undefined }
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) } }
}

/** A chart with no file: typed in from a paper chart. */
export async function createBlankChart(): Promise<void> {
  const { admin, p } = await me()
  const { data, error } = await admin.from(TANK_CHART_TABLE).insert({ company_id: p.company_id, created_by: p.id, title: 'New tank chart', read_status: 'manual' }).select('id').single()
  if (error || !data) throw new Error(error?.message ?? 'Could not start the chart')
  revalidatePath(BASE)
  redirect(`${BASE}/${data.id}`)
}

/** Remove a chart from the library: the construction office roles, or the person who added it. The file goes too once no other chart uses it. */
export async function deleteChart(id: string): Promise<void> {
  const { admin, p, row } = await chartFor(id)
  if (!canReadConstruction(p) && row.created_by !== p.id) throw new Error('Only the office or the person who added this chart can remove it')
  await admin.from(TANK_CHART_TABLE).delete().eq('id', id).eq('company_id', p.company_id)
  if (row.file_path) {
    const { count } = await admin.from(TANK_CHART_TABLE).select('id', { count: 'exact', head: true }).eq('company_id', p.company_id).eq('file_path', row.file_path)
    if (!count) await admin.storage.from(TANK_CHART_BUCKET).remove([row.file_path])
  }
  revalidatePath(BASE)
  redirect(BASE)
}

/** Tie this chart to a site (and, when named, one tank there). The number is taken as the site list spells it. */
export async function addChartSite(id: string, site: string, tankLabel: string): Promise<SaveResult> {
  try {
    const { admin, p } = await chartFor(id)
    const typed = String(site ?? '').trim().slice(0, 40)
    if (!siteKey(typed)) return { ok: false, error: 'Pick a site, or type its number.' }
    const hit = await siteByNumber(admin, p.company_id, typed)
    const res = await linkChartToSite(admin, { companyId: p.company_id, chartId: id, site: hit?.site_number ?? typed, tankLabel, source: 'manual', by: p.id })
    if (!res.ok) return { ok: false, error: res.error }
    revalidatePath(BASE); revalidatePath(`${BASE}/${id}`)
    return { ok: true, note: res.existed ? 'That site was already on this chart.' : hit ? undefined : `${typed} is not in the site list. It was linked as typed.` }
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) } }
}

/** Take a site off a chart. Only the link goes; the chart and the site stay. */
export async function removeChartSite(id: string, linkId: string): Promise<void> {
  const { admin, p } = await chartFor(id)
  await admin.from(CHART_SITE_TABLE).delete().eq('id', linkId).eq('tank_chart_id', id).eq('company_id', p.company_id)
  revalidatePath(BASE); revalidatePath(`${BASE}/${id}`)
}

const toHit = (r: TankChartRow, want: number | null, total: number | null, siteTanks?: string[]): ChartHit => {
  const at = inchesAt(r.points, want)
  const n = (v: number | null | undefined) => v === null || v === undefined ? null : Number(v)
  const cap = n(r.capacity_gallons), nom = n(r.nominal_gallons)
  return {
    id: r.id, title: r.title, manufacturer: r.manufacturer, size: chartSize(r), diameter_in: n(r.diameter_in),
    hasTable: (r.points ?? []).length > 0, hasFile: !!r.file_path, capacity_gallons: cap, nominal_gallons: nom, capacity: cap === null ? null : gal(cap),
    // The gallons typed are this tank's nominal size: say what the chart's actual capacity is.
    actual: cap !== null && total !== null && cap !== total && nom === total ? gal(cap) : null,
    b: at ? inch(at.inches).replace('"', '') : null, bGallons: at ? gal(at.gallons) : null,
    ...(siteTanks ? { siteTanks } : {}),
  }
}

/**
 * For the droptube form: every chart on file for a tank of EXACTLY these gallons, each with the inches it shows
 * for the 93% gallons. One match is the chart; several are a list for the tech to pick from.
 */
export async function findTankCharts(totalGallons: string, ullageGallons: string): Promise<ChartHit[]> {
  const total = chartNum(totalGallons)
  if (total === null || total <= 0) return []
  const { admin, p } = await me()
  const { data } = await admin.from(TANK_CHART_TABLE).select('*').eq('company_id', p.company_id).or(`capacity_gallons.eq.${total},nominal_gallons.eq.${total}`).order('diameter_in', { ascending: true }).order('title').limit(25)
  const want = chartNum(ullageGallons)
  return ((data ?? []) as TankChartRow[]).map(r => toHit(r, want, total))
}

/**
 * For the droptube form: the charts linked to this site, one per chart with the tanks it is linked for. They are
 * offered ahead of the gallons matches. The inches are for the 93% gallons typed so far (none yet = no inches).
 */
export async function findSiteCharts(site: string, ullageGallons: string, totalGallons = ''): Promise<ChartHit[]> {
  if (!siteKey(site)) return []
  const { admin, p } = await me()
  const links = await linksForSite(admin, p.company_id, site)
  if (!links.length) return []
  const tanks = new Map<string, string[]>()
  for (const l of links) tanks.set(l.tank_chart_id, [...(tanks.get(l.tank_chart_id) ?? []), ...(l.tank_label ? [l.tank_label] : [])])
  const { data } = await admin.from(TANK_CHART_TABLE).select('*').eq('company_id', p.company_id).in('id', [...tanks.keys()].slice(0, 50))
  const want = chartNum(ullageGallons)
  const first = (r: TankChartRow) => [...(tanks.get(r.id) ?? [])].sort()[0] ?? '~'
  return ((data ?? []) as TankChartRow[]).sort((a, b) => first(a).localeCompare(first(b), undefined, { numeric: true }) || a.title.localeCompare(b.title)).map(r => toHit(r, want, chartNum(totalGallons), [...(tanks.get(r.id) ?? [])].sort()))
}

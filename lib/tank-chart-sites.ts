import type { SupabaseClient } from '@supabase/supabase-js'
import { type ChartSiteLink, CHART_SITE_TABLE, siteKey, tidyTank } from '@/lib/tank-charts'

/**
 * Sites that use a tank chart: the server side of the link table (callers pass their own admin client and have
 * already checked the chart belongs to the company). Pure rules (`siteKey`, `pickChart`) are in lib/tank-charts.ts.
 */
export async function linksForChart(admin: SupabaseClient, companyId: string, chartId: string): Promise<ChartSiteLink[]> {
  const { data } = await admin.from(CHART_SITE_TABLE).select('*').eq('company_id', companyId).eq('tank_chart_id', chartId).order('site_number').order('tank_label')
  return (data ?? []) as ChartSiteLink[]
}
export async function linksForSite(admin: SupabaseClient, companyId: string, site: string | null | undefined): Promise<ChartSiteLink[]> {
  const key = siteKey(site)
  if (!key) return []
  const { data } = await admin.from(CHART_SITE_TABLE).select('*').eq('company_id', companyId).eq('site_key', key).limit(100)
  return (data ?? []) as ChartSiteLink[]
}

/**
 * Tie a chart to a site (and a tank, when one is named). Never makes a double: the same chart + site + tank is
 * left as it is, and a link that had no tank yet (or came from the upload box) takes the tank name instead of a
 * second row being added.
 */
export async function linkChartToSite(admin: SupabaseClient, o: {
  companyId: string; chartId: string; site: string | null | undefined; tankLabel?: string | null
  source: ChartSiteLink['source']; installId?: string | null; by?: string | null
}): Promise<{ ok: boolean; existed?: boolean; error?: string }> {
  const site = (o.site ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
  const key = siteKey(site)
  if (!key) return { ok: false, error: 'That does not read as a site number.' }
  const label = tidyTank(o.tankLabel) || null
  const { data } = await admin.from(CHART_SITE_TABLE).select('*').eq('company_id', o.companyId).eq('tank_chart_id', o.chartId).eq('site_key', key)
  const have = (data ?? []) as ChartSiteLink[]
  const same = have.find(l => (l.tank_label ?? '').toLowerCase() === (label ?? '').toLowerCase())
  if (same || (!label && have.length)) return { ok: true, existed: true }
  const loose = have.find(l => !l.tank_label) ?? (o.source === 'droptube' ? have.find(l => l.source === 'upload') : undefined)
  if (loose) {
    const { error } = await admin.from(CHART_SITE_TABLE).update({ tank_label: label, ...(o.installId ? { droptube_install_id: o.installId } : {}) }).eq('id', loose.id).eq('company_id', o.companyId)
    return error ? { ok: false, error: error.message } : { ok: true }
  }
  const { error } = await admin.from(CHART_SITE_TABLE).insert({
    company_id: o.companyId, tank_chart_id: o.chartId, site_number: site, tank_label: label,
    source: o.source, droptube_install_id: o.installId ?? null, created_by: o.by ?? null,
  })
  if (error && error.code !== '23505') return { ok: false, error: error.message }
  return { ok: true, existed: !!error }
}

/**
 * A droptube installation was saved: its chart is linked to its site and tank. Links this same installation made
 * before (another chart, or the tank renamed) are taken back first, so a wrong pick does not stay on the site.
 * Never throws: the form's save must not fail over a link.
 */
export async function syncInstallChartLink(admin: SupabaseClient, o: { companyId: string; installId: string; chartId: string | null; site: string | null; tankLabel: string | null; by: string | null }): Promise<void> {
  try {
    await admin.from(CHART_SITE_TABLE).delete().eq('company_id', o.companyId).eq('droptube_install_id', o.installId).eq('source', 'droptube')
    if (o.chartId && siteKey(o.site)) await linkChartToSite(admin, { companyId: o.companyId, chartId: o.chartId, site: o.site, tankLabel: o.tankLabel, source: 'droptube', installId: o.installId, by: o.by })
  } catch (e) { console.error('tank chart site link failed', e) }
}

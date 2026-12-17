/**
 * Trailer & Equipment Log: database reads shared by /assets/trailers, On the Clock (/time/board) and the Crew Board
 * (/construction/crew). Rules live in lib/equipment-log.ts. Server-side only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { nyRange } from '@/lib/time-clock'
import { isTracked, isTruck, type LogAsset, type MoveRow } from '@/lib/equipment-log'

export const MOVE_COLS = 'id, asset_id, unit_text, kind, site, with_asset_id, person_id, person_name, person_email, happened_at, source, subject, has_att, pretrip_id, review, dismissed_at, note, mailbox_id, gmail_id'

export type BoardAsset = LogAsset & { name: string | null; status: string | null; is_active: boolean | null }

/** Every asset with its type, for the log's pickers and labels. */
export async function loadBoardAssets(admin: SupabaseClient, companyId: string): Promise<BoardAsset[]> {
  const { data } = await admin.from('assets').select('id, unit_number, name, status, is_active, email_aliases, asset_types(name)').eq('company_id', companyId)
  return (data ?? []).filter(a => a.unit_number).map(a => ({
    id: a.id as string, unit_number: a.unit_number as string, name: (a.name as string | null) ?? null, status: (a.status as string | null) ?? null,
    is_active: (a.is_active as boolean | null) ?? null, email_aliases: (a.email_aliases as string[] | null) ?? null,
    type: (a.asset_types as unknown as { name: string | null } | null)?.name ?? null,
  })).sort((a, b) => a.unit_number.localeCompare(b.unit_number, 'en', { numeric: true }))
}

/** The trailers and machines the log tracks (not retired, not inactive), and the trucks that pull them. */
export function splitAssets(assets: readonly BoardAsset[]) {
  const live = assets.filter(a => a.status !== 'retired' && a.is_active !== false && a.type !== 'Retired')
  return {
    trailers: live.filter(a => isTracked(a) && a.type !== 'Equipment' && a.type !== 'Machine'),
    machines: live.filter(a => isTracked(a) && (a.type === 'Equipment' || a.type === 'Machine')),
    trucks: live.filter(a => isTruck(a) || a.type === 'Other' && /^[A-Z]{1,2}\d{1,3}$/.test(a.unit_number)),
  }
}

/** Rows since a moment (newest first), paged past the 1,000-row cap. */
export async function loadMoves(admin: SupabaseClient, companyId: string, opts: { sinceDays?: number; assetId?: string; limit?: number } = {}): Promise<MoveRow[]> {
  const out: MoveRow[] = []
  const since = opts.sinceDays ? new Date(Date.now() - opts.sinceDays * 86_400_000).toISOString() : null
  const cap = opts.limit ?? 5000
  for (let from = 0; out.length < cap; from += 1000) {
    let q = admin.from('equipment_moves').select(MOVE_COLS).eq('company_id', companyId)
    if (since) q = q.gte('happened_at', since)
    if (opts.assetId) q = q.or(`asset_id.eq.${opts.assetId},with_asset_id.eq.${opts.assetId}`)
    const { data } = await q.order('happened_at', { ascending: false }).range(from, from + 999)
    out.push(...((data ?? []) as MoveRow[]))
    if (!data || data.length < 1000) break
  }
  return out.slice(0, cap)
}

/** A trailer or machine signed out on one day and not brought back that day. */
export type OutToday = {
  unit: string; assetId: string | null; truck: string | null; site: string | null; at: string
  personId: string | null; personName: string | null; personEmail: string | null
}

/** Everything signed out on `day` (YYYY-MM-DD, Eastern) and still out at the end of it; one line per unit (the latest). */
export async function equipmentOutOn(admin: SupabaseClient, companyId: string, day: string): Promise<OutToday[]> {
  const { from, before } = nyRange(day, day)
  const { data } = await admin.from('equipment_moves')
    .select('asset_id, unit_text, kind, site, person_id, person_name, person_email, happened_at, unit:assets!equipment_moves_asset_id_fkey(unit_number), truck:assets!equipment_moves_with_asset_id_fkey(unit_number)')
    .eq('company_id', companyId).in('kind', ['out', 'in']).is('dismissed_at', null)
    .gte('happened_at', from).lt('happened_at', before).order('happened_at', { ascending: true }).limit(2000)
  type R = { asset_id: string | null; unit_text: string | null; kind: string; site: string | null; person_id: string | null; person_name: string | null; person_email: string | null; happened_at: string; unit: { unit_number: string } | null; truck: { unit_number: string } | null }
  const last = new Map<string, R>()
  for (const r of (data ?? []) as unknown as R[]) {
    const key = r.asset_id ?? r.unit_text
    if (key) last.set(key, r)
  }
  return [...last.values()].filter(r => r.kind === 'out').map(r => ({
    unit: r.unit?.unit_number ?? r.unit_text ?? '?', assetId: r.asset_id, truck: r.truck?.unit_number ?? null, site: r.site, at: r.happened_at,
    personId: r.person_id, personName: r.person_name, personEmail: r.person_email?.toLowerCase() ?? null,
  })).sort((a, b) => a.unit.localeCompare(b.unit, 'en', { numeric: true }))
}

/** The units one person has out: by login, else by email, else by name. */
export function outFor(list: readonly OutToday[], who: { profileId?: string | null; email?: string | null; name?: string | null }): OutToday[] {
  const email = who.email?.toLowerCase() ?? null
  const name = who.name?.trim().toLowerCase() ?? null
  return list.filter(o =>
    (who.profileId && o.personId === who.profileId) ||
    (email && o.personEmail === email) ||
    (name && !o.personId && o.personName?.trim().toLowerCase() === name))
}

/** "T642 + BC3 with N14 to 40103": the short line the boards print. */
export function outLine(list: readonly OutToday[]): string {
  const trucks = [...new Set(list.map(o => o.truck).filter(Boolean))]
  const sites = [...new Set(list.map(o => o.site).filter(Boolean))]
  // Trailers first ("T745 + BC1"), then machines, as the crews write it.
  const units = [...list].sort((a, b) => Number(!/^T\d/i.test(a.unit)) - Number(!/^T\d/i.test(b.unit)) || a.unit.localeCompare(b.unit))
  return `${units.map(o => o.unit).join(' + ')}${trucks.length ? ` with ${trucks.join(', ')}` : ''}${sites.length ? ` to ${sites.join(', ')}` : ''}`
}

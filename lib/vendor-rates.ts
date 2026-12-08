/**
 * Vendor rate sheets (Trae, 12/8/26): a vendor's published prices (vac truck per hour, disposal per gallon ...) are kept
 * as con_vendor_usage rows whose summary starts "RATE - ". Rules only; the page is /construction/vendors/rates.
 */

export const RATE_PREFIX = /^rate\s*-\s*/i

export type RateRow = { id: string; vendor_id: string; used_on: string | null; summary: string | null; unit_price: number | null; unit: string | null; source: string | null }
export type RateLine = { id: string; group: string; what: string; price: number | null; unit: string | null }
export type RateSheet = { vendorId: string; source: string | null; asOf: string | null; lines: RateLine[] }

export const isRate = (summary: string | null | undefined) => RATE_PREFIX.test(summary ?? '')

/** "RATE - Disposal: Sludge / Tank Bottoms" -> group "Disposal", what "Sludge / Tank Bottoms". No "Group:" = "Trucks & crews". */
export function rateLine(r: RateRow): RateLine {
  const text = (r.summary ?? '').replace(RATE_PREFIX, '').trim()
  const cut = text.indexOf(':')
  const group = cut > 0 && cut <= 40 ? text.slice(0, cut).trim() : ''
  // "Disposal of Roll Off Contents: cost plus 10%" keeps its whole wording under Disposal
  const what = group && !/\s(of|at)\s/i.test(group) ? text.slice(cut + 1).trim() : text
  const name = !group ? 'Trucks & crews' : /\s(of|at)\s/i.test(group) ? group.split(/\s/)[0] : group
  return { id: r.id, group: name, what, price: r.unit_price, unit: r.unit }
}

/** One sheet per vendor; lines grouped, groups in the order a sheet is usually read, lines A to Z inside a group. */
export function buildSheets(rows: RateRow[]): Map<string, RateSheet> {
  const out = new Map<string, RateSheet>()
  for (const r of rows) {
    if (!isRate(r.summary)) continue
    const s = out.get(r.vendor_id) ?? { vendorId: r.vendor_id, source: null, asOf: null, lines: [] }
    s.lines.push(rateLine(r))
    if (r.source && !s.source) s.source = r.source
    if (r.used_on && (!s.asOf || r.used_on > s.asOf)) s.asOf = r.used_on
    out.set(r.vendor_id, s)
  }
  for (const s of out.values()) s.lines.sort((a, b) => groupRank(a.group) - groupRank(b.group) || a.group.localeCompare(b.group) || a.what.localeCompare(b.what))
  return out
}

const GROUP_ORDER = ['trucks & crews', 'pump out', 'confined space entry cleaning', 'labor', 'equipment', 'roll off', 'disposal', 'storage', 'sampling']
function groupRank(g: string) {
  const i = GROUP_ORDER.indexOf(g.toLowerCase())
  return i < 0 ? GROUP_ORDER.length : i
}

/** Every word typed must be somewhere in the vendor's name / type or in the line itself. */
export function matches(q: string, vendorText: string, line: RateLine) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = `${vendorText} ${line.group} ${line.what} ${line.unit ?? ''}`.toLowerCase()
  return words.every(w => hay.includes(w))
}

export function rateText(line: RateLine) {
  if (line.price == null) return '—'
  const money = line.price.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
  return line.unit ? `${money} / ${line.unit}` : money
}

/**
 * Tank chart library: every tank chart RP can find, searchable by the tank's max gallons and diameter, so the
 * Droptube Installation form can pull up the chart for the tank being worked on and read B (the inches at 93%) off it.
 *
 * PURE module: shapes, the table parser, the look-up arithmetic. One row per chart (one tank size).
 */
export const TANK_CHART_BUCKET = 'construction-docs'
export const TANK_CHART_TABLE = 'tank_charts'
/** [inches, gallons] */
export type ChartPoint = [number, number]
export type TankChartRow = {
  id: string; company_id: string
  title: string; manufacturer: string | null
  /** ACTUAL capacity: the gallons on the chart's last line. `nominal_gallons` is the size it is sold as (12,000). */
  capacity_gallons: number | null; nominal_gallons?: number | null; diameter_in: number | null; length_in: number | null
  points: ChartPoint[] | null
  file_path: string | null; file_name: string | null; page: number | null
  /** False when the file is not a picture of the chart (a printed email that turned the chart into typed lines). The page then shows the chart sheet made from the table. */
  file_is_chart?: boolean | null
  read_status: 'unread' | 'reading' | 'read' | 'failed' | 'manual'; read_note: string | null
  notes: string | null
  created_by: string | null; created_at: string; updated_at: string
}
export const CHART_FILE_TYPES = /\.(pdf|jpe?g|png|webp|heic|heif)$/i
export const MAX_CHART_FILE = 30_000_000
export const MAX_POINTS = 4000

/** A number as a tech types it: 12044, 12,044, 12,044 gal, 96", 95.5. Null when it is not one. */
export function chartNum(v: string | number | null | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = (v ?? '').replace(/,/g, '').replace(/["”″]|gal(lons?)?\.?|in(ch(es)?)?\.?/gi, '').trim()
  if (!s || !/^\d+(\.\d+)?$/.test(s)) return null
  return Number(s)
}

/** Keeps the rows that can be a chart line, one per inch mark, in order. */
export function cleanPoints(raw: unknown): ChartPoint[] {
  if (!Array.isArray(raw)) return []
  const seen = new Map<number, number>()
  for (const p of raw) {
    if (!Array.isArray(p) || p.length < 2) continue
    const i = Number(p[0]), g = Number(p[1])
    if (!Number.isFinite(i) || !Number.isFinite(g) || i < 0 || i > 600 || g < 0 || g > 500_000) continue
    seen.set(Math.round(i * 1000) / 1000, Math.round(g * 100) / 100)
    if (seen.size >= MAX_POINTS) break
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0])
}

const LINE = /^(\d+(?:\.\d+)?)(?:[ -](\d+)\/(\d+))?\s*(?:["”″]|in\.?)?\s*[,;:=|\t ]\s*(\d[\d,]*(?:\.\d+)?)\s*(?:gal(?:lons?)?\.?)?$/i
/**
 * A chart typed or pasted in, one line per mark: "105 11,200", "105,11200", "104 1/2  11150", "105" = 11200 gal".
 * Lines that are not an inches / gallons pair (headings, blanks) are skipped and counted.
 */
export function parseChartTable(text: string | null | undefined): { points: ChartPoint[]; skipped: number } {
  const rows: ChartPoint[] = []
  let skipped = 0
  for (const line of (text ?? '').split(/\r?\n/).slice(0, MAX_POINTS * 2)) {
    const t = line.trim().slice(0, 80)
    if (!t) continue
    const m = t.match(LINE)
    if (!m) { skipped++; continue }
    const inches = Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0)
    rows.push([inches, Number(m[4].replace(/,/g, ''))])
  }
  return { points: cleanPoints(rows), skipped }
}
const trim = (n: number) => String(Math.round(n * 1000) / 1000)
export const chartTableText = (points: ChartPoint[] | null | undefined) => (points ?? []).map(([i, g]) => `${trim(i)}  ${trim(g)}`).join('\n')

/**
 * Step 2 of the droptube procedure, done on the chart: the line whose gallons are CLOSEST to the gallons wanted,
 * and the inches on it. Null when the chart has no table or the gallons are past the end of it.
 */
/**
 * Lines that break the chart's order: a gallons figure higher than both its neighbours, or lower than both. On a real
 * chart the gallons only go up, so these are typos in the source (a Sheetz sheet has 27" = 132 gallons where 1,320 belongs).
 */
export function outOfOrder(points: ChartPoint[] | null | undefined): ChartPoint[] {
  const pts = points ?? []
  // Compared with the two lines before and the two after: a line out of order with two or more of them is the odd one
  // (its neighbours are each out of order with only that one line).
  return pts.filter(([, g], k) => {
    let breaks = 0
    for (const j of [k - 2, k - 1]) if (j >= 0 && pts[j][1] > g) breaks++
    for (const j of [k + 1, k + 2]) if (j < pts.length && pts[j][1] < g) breaks++
    return breaks >= 2
  })
}

export function inchesAt(points: ChartPoint[] | null | undefined, gallons: number | null): { inches: number; gallons: number } | null {
  // A typo line is never the answer: the closest line is found among the lines that are in order.
  const odd = new Set(outOfOrder(points))
  const pts = (points ?? []).filter(p => !odd.has(p))
  if (!pts.length || gallons === null || !(gallons > 0)) return null
  const top = Math.max(...pts.map(p => p[1]))
  if (gallons > top * 1.005) return null
  let best = pts[0]
  for (const p of pts) if (Math.abs(p[1] - gallons) < Math.abs(best[1] - gallons)) best = p
  return { inches: best[0], gallons: best[1] }
}

/** Things about a chart's table worth a second look before trusting it. */
export function chartProblems(r: Pick<TankChartRow, 'points' | 'capacity_gallons' | 'diameter_in'>): string[] {
  const out: string[] = [], pts = r.points ?? []
  if (!pts.length) return out
  const odd = outOfOrder(pts)
  if (odd.length) out.push(`Out of order (probably a typo, check the chart): ${odd.slice(0, 6).map(([i, g]) => `${trim(i)}" = ${gal(g)} gal`).join(', ')}${odd.length > 6 ? ` and ${odd.length - 6} more` : ''}. The droptube look-up skips these lines.`)
  else if (pts.some((p, k) => k > 0 && p[1] < pts[k - 1][1])) out.push('The gallons go DOWN somewhere in the table. A line was probably read or typed wrong.')
  const top = pts[pts.length - 1]
  if (r.capacity_gallons && Math.abs(top[1] - r.capacity_gallons) > r.capacity_gallons * 0.03) out.push(`The last line of the table is ${gal(top[1])} gallons, but the tank is listed as ${gal(r.capacity_gallons)}.`)
  if (r.diameter_in && Math.abs(top[0] - r.diameter_in) > 2) out.push(`The table stops at ${trim(top[0])}", but the diameter is listed as ${trim(r.diameter_in)}".`)
  return out
}

export const gal = (n: number | null | undefined) => n === null || n === undefined ? '' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })
export const inch = (n: number | null | undefined) => n === null || n === undefined ? '' : `${trim(Number(n))}"`
/** "12,044 gal · 120" dia x 246" long" */
export function chartSize(r: Pick<TankChartRow, 'capacity_gallons' | 'nominal_gallons' | 'diameter_in' | 'length_in'>): string {
  const dims = [r.diameter_in ? `${inch(r.diameter_in)} dia` : '', r.length_in ? `${inch(r.length_in)} long` : ''].filter(Boolean).join(' x ')
  const nominal = r.nominal_gallons && Number(r.nominal_gallons) !== Number(r.capacity_gallons) ? ` (${gal(r.nominal_gallons)} nominal)` : ''
  return [r.capacity_gallons ? `${gal(r.capacity_gallons)} gal${nominal}` : r.nominal_gallons ? `${gal(r.nominal_gallons)} gal nominal` : 'gallons not set', dims].filter(Boolean).join(' · ')
}
/**
 * The pages of a file that hold ONE chart (0-based, for pdf-lib): from the page the chart starts on up to the page
 * before the next chart that starts later in the same file, else to the end of the file. At most `MAX_CHART_PAGES`.
 * `others` = the start pages of the other charts read off the same file.
 */
export const MAX_CHART_PAGES = 6
export function chartPages(page: number | null | undefined, others: (number | null | undefined)[], total: number): number[] {
  if (!(total > 0)) return []
  const start = page && page >= 1 && page <= total ? page : 1
  const later = others.filter((n): n is number => typeof n === 'number' && n > start && n <= total)
  const end = Math.min(later.length ? Math.min(...later) - 1 : total, start + MAX_CHART_PAGES - 1)
  return Array.from({ length: end - start + 1 }, (_, k) => start - 1 + k)
}

/** Inches the way a tank chart prints them: 10-3/8, 47, 0-1/16. Anything not on a 1/16 mark keeps its decimals. */
export function inchFraction(n: number): string {
  const whole = Math.floor(n + 1e-9), sixteenths = Math.round((n - whole) * 16)
  if (Math.abs((n - whole) * 16 - sixteenths) > 0.01) return trim(n)
  if (sixteenths === 0) return String(whole)
  if (sixteenths === 16) return String(whole + 1)
  let num = sixteenths, den = 16
  while (num % 2 === 0) { num /= 2; den /= 2 }
  return `${whole}-${num}/${den}`
}

export const safeFileName = (name: string) => name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'tank-chart'

/** What the droptube form is handed for each chart that fits the site or matches the tank's gallons. */
export type ChartHit = {
  id: string; title: string; manufacturer: string | null; size: string
  diameter_in: number | null; hasTable: boolean; hasFile: boolean
  /** The tank's ACTUAL gallons on this chart (its last line) and its nominal size, as numbers; `capacity` = the actual as the form shows it ("12,044"). */
  capacity_gallons: number | null; nominal_gallons: number | null; capacity: string | null
  /** The chart's actual capacity, when the gallons typed matched its nominal size instead. */
  actual: string | null
  /** Inches on this chart for the 93% gallons, and the gallons on that line. */
  b: string | null; bGallons: string | null
  /** Set when the chart is linked to the form's site: the tanks it is linked for ("Tank 2 PUL"; empty = the site in general). */
  siteTanks?: string[]
}

/* ── Sites that use a chart ─────────────────────────────────────────────────────────────────────────────────── */
export const CHART_SITE_TABLE = 'tank_chart_sites'
export type ChartSiteLink = {
  id: string; company_id: string; tank_chart_id: string
  site_number: string; site_key: string | null; tank_label: string | null
  source: 'manual' | 'droptube' | 'upload' | 'import'; droptube_install_id: string | null
  /** Where an imported link was found (a Dropbox folder, a saved email). */
  note?: string | null
  created_by: string | null; created_at: string
}
/**
 * The one spelling of a site number, the same answer as the database's con_site_key():
 * "SU -1800 (80015635)" / "su 1800" -> SU1800, "1600-CPG" -> CPG1600, "Wawa 8659" -> WAWA8659, "34006" -> 34006.
 */
export function siteKey(site: string | null | undefined): string | null {
  const s = (site ?? '').trim().toUpperCase()
  let m: RegExpMatchArray | null
  if ((m = s.match(/^SU\s*-?\s*(\d+[A-Z]?)/))) return `SU${m[1]}`
  if ((m = s.match(/^(\d+)\s*-\s*CPG$/))) return `CPG${m[1]}`
  if ((m = s.match(/^\d{3,5}\s*\/\s*(\d{5})$/))) return m[1]
  return s.replace(/[^A-Z0-9]/g, '') || null
}
export const tidyTank = (v: string | null | undefined) => (v ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)
const sameTank = (a: string | null | undefined, b: string | null | undefined) => tidyTank(a).toLowerCase() === tidyTank(b).toLowerCase()

/**
 * The droptube form's chart list and the chart it uses without being told: the site's own charts first, then the
 * gallons matches. Used by itself: the one site chart linked for THIS tank whose gallons (actual or nominal) agree with what was typed;
 * failing that, the only chart on file for exactly those gallons. A chart the tech picked always wins.
 */
export function pickChart(siteHits: ChartHit[], gallonHits: ChartHit[], o: { pickedId: string | null; tankLabel: string; totalGallons: number | null }): { all: ChartHit[]; picked: ChartHit | null } {
  const all = [...siteHits, ...gallonHits.filter(h => !siteHits.some(s => s.id === h.id))]
  const mine = o.totalGallons === null || !tidyTank(o.tankLabel) ? [] : siteHits.filter(h => (h.capacity_gallons === o.totalGallons || h.nominal_gallons === o.totalGallons) && (h.siteTanks ?? []).some(t => sameTank(t, o.tankLabel)))
  const auto = mine.length === 1 ? mine[0] : gallonHits.length === 1 ? gallonHits[0] : null
  return { all, picked: all.find(h => h.id === o.pickedId) ?? auto }
}

/** "34006 (Tank 2 PUL, Tank 3 DSL)" per site, for a chart's row in the library. */
export function linkedSitesText(links: Pick<ChartSiteLink, 'site_number' | 'site_key' | 'tank_label'>[], max = 6): string {
  const by = new Map<string, { site: string; tanks: string[] }>()
  for (const l of links) {
    const k = l.site_key ?? l.site_number
    const row = by.get(k) ?? { site: l.site_number, tanks: [] }
    if (l.tank_label && !row.tanks.some(t => sameTank(t, l.tank_label))) row.tanks.push(l.tank_label)
    by.set(k, row)
  }
  const out = [...by.values()].sort((a, b) => a.site.localeCompare(b.site, undefined, { numeric: true })).map(r => r.tanks.length ? `${r.site} (${r.tanks.sort().join(', ')})` : r.site)
  return out.length > max ? `${out.slice(0, max).join(' · ')} · +${out.length - max} more` : out.join(' · ')
}

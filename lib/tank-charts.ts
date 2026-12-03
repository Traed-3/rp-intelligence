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
export function inchesAt(points: ChartPoint[] | null | undefined, gallons: number | null): { inches: number; gallons: number } | null {
  const pts = points ?? []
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
  if (pts.some((p, k) => k > 0 && p[1] < pts[k - 1][1])) out.push('The gallons go DOWN somewhere in the table. A line was probably read or typed wrong.')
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
export const safeFileName = (name: string) => name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'tank-chart'

/** What the droptube form is handed for each chart that matches the tank's gallons. */
export type ChartHit = {
  id: string; title: string; manufacturer: string | null; size: string
  diameter_in: number | null; hasTable: boolean; hasFile: boolean
  /** The chart's actual capacity, when the gallons typed matched its nominal size instead. */
  actual: string | null
  /** Inches on this chart for the 93% gallons, and the gallons on that line. */
  b: string | null; bGallons: string | null
}

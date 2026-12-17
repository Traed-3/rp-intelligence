import { canWriteInventory } from '@/lib/inventory'
import { noAccountingOrHr } from '@/lib/role-access'
/**
 * Customer-supplied materials (Trae, 12/17/26: "a place in rpintel to log all materials supplied by customer - specifically
 * dispensers", under Inventory). Equipment the customer owns and ships to us or to the site: 7-Eleven / Sunoco dispensers,
 * valances, card readers ... It is NOT our stock: no cost, never in stock_on_hand.
 * Pure rules, safe in client components. Table: customer_supplied_items (+ customer_supplied_events).
 */
import type { Tone } from '@/components/ui/status-pill'

export const CSI_PATH = '/inventory/customer-supplied'

/** Who may log and move customer-supplied items: everyone who may post inventory, plus the office (Kelly Sorensen logs the
 *  deliveries at the shop and is office_staff) and construction admin. Nothing here carries a price, so the office is safe. */
export const CSI_WRITE_EXTRA_ROLES: readonly string[] = ['office_staff', 'construction_admin']
export function canWriteCsi(role: string | null | undefined) {
  return !!role && (canWriteInventory(role) || CSI_WRITE_EXTRA_ROLES.includes(role))
}
/** Deleting a line is for the office side only (a tech marks it Returned instead). */
export function canDeleteCsi(role: string | null | undefined) {
  return canWriteCsi(role) && !noAccountingOrHr(role ?? '')
}
export const CSI_PHOTO_BUCKET = 'construction-docs'
export const CSI_MAX_PHOTOS = 24
/** At most this many rows from one "Log a delivery" (M&M brought 20 at once on 12/16/26). */
export const CSI_MAX_BATCH = 60

export const CSI_TYPES = [
  { key: 'dispenser', label: 'Dispenser', plural: 'Dispensers' },
  { key: 'valance', label: 'Valance / topper', plural: 'Valances' },
  { key: 'hanging_hardware', label: 'Hoses & nozzles', plural: 'Hoses & nozzles' },
  { key: 'payment', label: 'Card reader / payment', plural: 'Card readers' },
  { key: 'stp', label: 'STP / pump', plural: 'STPs' },
  { key: 'atg', label: 'ATG / tank monitor', plural: 'ATGs' },
  { key: 'canopy', label: 'Canopy / signage', plural: 'Canopy & signage' },
  { key: 'other', label: 'Other', plural: 'Other' },
] as const
export type CsiType = (typeof CSI_TYPES)[number]['key']
export const isCsiType = (v: unknown): v is CsiType => CSI_TYPES.some(t => t.key === v)
export const typeLabel = (k: string) => CSI_TYPES.find(t => t.key === k)?.label ?? k

/** Where the item is in its life. Order = the order it happens in. */
export const CSI_STATUSES = [
  { key: 'expected', label: 'Expected', long: 'Coming, not here yet', tone: 'info' },
  { key: 'at_rps', label: 'At RPS', long: 'Received, at our shop or yard', tone: 'warning' },
  { key: 'at_site', label: 'At the site', long: 'Taken to the site, not set yet', tone: 'brand' },
  { key: 'installed', label: 'Installed', long: 'Set and running', tone: 'success' },
  { key: 'returned', label: 'Returned', long: 'Sent back or picked up by the customer', tone: 'muted' },
] as const satisfies readonly { key: string; label: string; long: string; tone: Tone }[]
export type CsiStatus = (typeof CSI_STATUSES)[number]['key']
export const isCsiStatus = (v: unknown): v is CsiStatus => CSI_STATUSES.some(s => s.key === v)
export const statusMeta = (k: string) => CSI_STATUSES.find(s => s.key === k) ?? CSI_STATUSES[1]

export const CUSTOMERS = ['7-Eleven', 'Sunoco', 'Global', 'Wawa', 'Sheetz', 'Speedway', 'Royal Farms', 'Independent']
export const MANUFACTURERS = ['Gilbarco', 'Wayne', 'Bennett', 'Tokheim', 'Dover', 'Veeder-Root', 'Franklin Fueling', 'OPW', 'Husky', 'Verifone', 'Invenco']

export type CsiPhoto = { id: string; path: string; name: string; at: string; by: string | null }

export type CsiItem = {
  id: string; company_id: string; batch_id: string | null; item_type: CsiType; description: string | null
  manufacturer: string | null; model: string | null; serial_number: string | null; quantity: number
  customer: string | null; site_number: string | null; site_id: string | null; con_job_id: string | null
  status: CsiStatus; shipped_by: string | null; reference: string | null; expected_date: string | null
  received_date: string | null; received_by: string | null; storage_location: string | null
  condition: 'good' | 'damaged'; damage_notes: string | null; delivered_date: string | null; delivered_by: string | null
  installed_date: string | null; returned_date: string | null; notes: string | null; photos: CsiPhoto[]
  created_by: string | null; created_by_name: string | null; created_at: string; updated_at: string
}
export const CSI_COLS = 'id, company_id, batch_id, item_type, description, manufacturer, model, serial_number, quantity, customer, site_number, site_id, con_job_id, status, shipped_by, reference, expected_date, received_date, received_by, storage_location, condition, damage_notes, delivered_date, delivered_by, installed_date, returned_date, notes, photos, created_by, created_by_name, created_at, updated_at'

/**
 * One line of the serial box. A line copied out of a spreadsheet (serial in one column, store in the next) carries its
 * store after a tab: "EN00369724<tab>SU-700".
 */
export type SerialLine = { serial: string; site: string | null }

const cleanSerial = (raw: string) =>
  raw.replace(/\s+/g, ' ').trim().replace(/^(s\/?n|serial(\s*#|\s*no\.?)?)\s*[:#-]?\s*/i, '').slice(0, 60)

/** A site number as these forms keep it: upper case, single spaces, at most 30 letters. Blank = null. */
export function cleanSiteNumber(raw: string | null | undefined): string | null {
  const s = (raw ?? '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 30)
  return s || null
}

/**
 * Serial numbers typed one per line (or split by commas / semicolons), each with the store pasted beside it when there is
 * one. Blank lines dropped, case kept, doubles dropped (the first one wins).
 */
export function parseSerialLines(text: string | null | undefined): SerialLine[] {
  const out: SerialLine[] = []
  const seen = new Set<string>()
  const add = (raw: string, site: string | null) => {
    const s = cleanSerial(raw)
    if (!s || seen.has(s.toUpperCase())) return
    seen.add(s.toUpperCase())
    out.push({ serial: s, site })
  }
  for (const line of (text ?? '').split(/[\n;]+/)) {
    if (line.includes('\t')) {
      const cells = line.split('\t').map(c => c.trim()).filter(Boolean)
      if (cells.length) add(cells[0], cleanSiteNumber(cells[1]))
    } else for (const part of line.split(',')) add(part, null)
  }
  return out
}

/** Just the serial numbers (see parseSerialLines). */
export function parseSerials(text: string | null | undefined): string[] {
  return parseSerialLines(text).map(l => l.serial)
}

/**
 * The store each logged line is for (Trae, 12/17/26: "I want the serial numbers to be tied to the stores they are for").
 * In order: the line's own Store box, the store pasted beside its serial, the delivery's Site #. Rows come out of
 * `batchRows` with the serial rows first, so row i is serial line i.
 */
export function rowSites(rowCount: number, lines: SerialLine[], boxes: readonly (string | null | undefined)[], delivery: string | null | undefined): (string | null)[] {
  return Array.from({ length: Math.max(0, rowCount) }, (_, i) => cleanSiteNumber(boxes[i]) ?? lines[i]?.site ?? cleanSiteNumber(delivery))
}

/** The key that keeps a line's Store box with its serial when lines are added or moved in the serial box. */
export function rowKey(serial: string | null, index: number): string {
  return serial ? `s:${serial.toUpperCase()}` : `n:${index}`
}

/**
 * How one delivery becomes rows. Every serial number gets its own row. A dispenser with no serial yet still gets
 * one row per unit (each one has its own serial to fill in later and goes to its own island). Anything else with no
 * serials is ONE row carrying the quantity (three valances = one line, Qty 3).
 */
export function batchRows(type: CsiType, quantity: number, serials: string[]): { serial: string | null; quantity: number }[] {
  const qty = Math.max(1, Math.floor(Number.isFinite(quantity) ? quantity : 1))
  if (serials.length) {
    const rows: { serial: string | null; quantity: number }[] = serials.map(s => ({ serial: s, quantity: 1 }))
    // More units than serials typed: dispensers get blank rows for the rest; other kinds one row with the rest.
    const rest = qty - serials.length
    if (rest > 0) {
      if (type === 'dispenser') for (let i = 0; i < rest; i++) rows.push({ serial: null, quantity: 1 })
      else rows.push({ serial: null, quantity: rest })
    }
    return rows
  }
  if (type === 'dispenser') return Array.from({ length: qty }, () => ({ serial: null, quantity: 1 }))
  return [{ serial: null, quantity: qty }]
}

/** One line naming the item: "Gilbarco Encore 700 S · 3+0" / "Valance / topper ×3". */
export function itemTitle(i: Pick<CsiItem, 'item_type' | 'manufacturer' | 'model' | 'description' | 'quantity'>): string {
  const name = [i.manufacturer, i.model].filter(Boolean).join(' ')
  const head = name || typeLabel(i.item_type)
  const tail = i.description && i.description !== head ? ` · ${i.description}` : ''
  return `${head}${tail}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`
}

/** The date that goes with where it is now ("At the site since 12/16/26"). */
export function statusDate(i: Pick<CsiItem, 'status' | 'expected_date' | 'received_date' | 'delivered_date' | 'installed_date' | 'returned_date'>): string | null {
  switch (i.status) {
    case 'expected': return i.expected_date
    case 'at_rps': return i.received_date
    case 'at_site': return i.delivered_date
    case 'installed': return i.installed_date
    case 'returned': return i.returned_date
  }
}

/** The date column a status move fills in, and the "by" column when there is one. */
export const STATUS_DATE_COL: Record<CsiStatus, { date: keyof CsiItem; by?: keyof CsiItem }> = {
  expected: { date: 'expected_date' },
  at_rps: { date: 'received_date', by: 'received_by' },
  at_site: { date: 'delivered_date', by: 'delivered_by' },
  installed: { date: 'installed_date' },
  returned: { date: 'returned_date' },
}

/** Every word must be in the item's text (site, serial, model, customer, where it is, packing slip ...). */
export function matchesSearch(i: CsiItem, q: string, jobText = ''): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = [i.site_number, i.serial_number, i.manufacturer, i.model, i.description, i.customer, i.storage_location,
    i.reference, i.shipped_by, i.received_by, i.delivered_by, i.notes, i.condition === 'damaged' ? `damaged ${i.damage_notes ?? ''}` : '',
    typeLabel(i.item_type), jobText].join(' ').toLowerCase()
  return words.every(w => hay.includes(w))
}

export const fmtDay = (d: string | null | undefined) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: '2-digit' }) : ''

/** Today in Eastern time as YYYY-MM-DD. */
export const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'))

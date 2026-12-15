/**
 * Truck Tools — every tool bought on a receipt emailed to Construction Receipts goes on its truck's list by itself
 * (Trae, 12/14/26: "go back thru receipts.rp and create a list of tools purchased for each truck - and I want a running
 * list that everytime they purchase a tool it goes on the list and it can be seen").
 *
 * The receipts are already in billing_inbox_documents with their lines read (lib/billing-inbox-sync.ts). This pass:
 *   1. finds the truck: a unit number or alias in the email subject ("21.17 HDP O15 wire strippers"), else on the receipt's
 *      PO / job box ("Q17 TOOL STOCK"), else the truck on the expense the receipt became;
 *   2. asks Claude (Haiku) which receipt lines are TOOLS (not supplies, parts, materials, fuel), joining the two-line
 *      barcode + description pairs Home Depot prints, and naming each tool plainly;
 *   3. files one asset_tool_items row per tool: cost = its line(s) + its share of the tax, date = the receipt date,
 *      who bought it, the receipt link. No truck named = asset_id NULL with a suggested truck (the buyer's usual truck),
 *      shown on /assets/tools under "Needs a truck" for the office to place with one click.
 *
 * Idempotent: a receipt is read once (billing_inbox_documents.tools_scanned_at) and each tool row carries
 * (source_document_id, source_key), unique. A refusal for Claude credit leaves the receipt unread for the next tick.
 */

import { createHash } from 'node:crypto'
import Anthropic from '@anthropic-ai/sdk'
import { createAdminClient } from '@/lib/supabase/admin'
import { INBOX_BUCKET } from '@/lib/billing-inbox-sync'
import { clearOutOfCredit, isOutOfCredit, noteOutOfCredit } from '@/lib/anthropic-credit'
import { logClaudeUsage } from '@/lib/ai-usage'
import { plausibleDate, RECEIPT_INBOXES } from '@/lib/receipt-expense-import'
import { resolveSubmitter, type Submitter } from '@/lib/receipt-submitter'
import { DEFAULT_REPEAT_WINDOW_MONTHS, loadRepeatsForNewItem } from '@/lib/asset-tools'
import { notifyRepeatToolPurchase } from '@/lib/notifications'

type Admin = ReturnType<typeof createAdminClient>

const MODEL = process.env.TRUCK_TOOLS_MODEL ?? 'claude-haiku-5-5'
const FALLBACK_MODEL = 'claude-sonnet-4-6'

/** Who may put a waiting tool on a truck, move one, or mark one "not a truck tool". Never the field roles or a viewer. */
export const TOOL_ASSIGN_ROLES: readonly string[] = [
  'owner', 'manager', 'shop_manager', 'construction_manager', 'construction_superintendent', 'construction_admin',
  'office_staff', 'parts_manager',
]
export const canAssignTools = (role: string | null | undefined) => !!role && TOOL_ASSIGN_ROLES.includes(role)

// ── Finding the truck ────────────────────────────────────────────────────────

export type TruckAsset = { id: string; unit_number: string; email_aliases?: string[] | null }

/** Asset types that are trucks a crew carries tools on; the rest (trailers, equipment, buildings) go lower in the pickers. */
export const TRUCK_TYPE_NAMES = ['Service Truck', 'Pickup Truck', 'Employee Vehicle']
type PickerAsset = { id: string; unit_number: string; status?: string | null; is_active?: boolean | null; asset_type?: { name: string | null } | { name: string | null }[] | null }
const typeName = (a: PickerAsset) => (Array.isArray(a.asset_type) ? a.asset_type[0]?.name : a.asset_type?.name) ?? null
/** The truck pickers: trucks first, then other units; retired and inactive units left out (unless already chosen). */
export function truckPickerGroups<T extends PickerAsset>(assets: readonly T[], keep: string | null = null): { trucks: T[]; other: T[] } {
  const live = assets.filter(a => a.id === keep || (a.status !== 'retired' && a.is_active !== false && typeName(a) !== 'Retired'))
  return { trucks: live.filter(a => TRUCK_TYPE_NAMES.includes(typeName(a) ?? '')), other: live.filter(a => !TRUCK_TYPE_NAMES.includes(typeName(a) ?? '')) }
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const UNIT_SHAPE = /^([A-Z]{1,3})(\d{1,3}[A-Z]?)$/i

/**
 * The pattern a unit number is written in by the crews: "O15", "o15", "Q-17", "TT 20", and "015" for O15 (a zero typed for
 * the letter O, seen on receipts and tickets). Single-letter units take a hyphen but not a space ("A 1/2" is not A1).
 */
function unitPattern(unit: string): RegExp | null {
  const m = unit.match(UNIT_SHAPE)
  if (!m) return null
  const letters = m[1].toUpperCase()
  const lettersRe = letters.split('').map(c => (c === 'O' ? '[O0]' : esc(c))).join('')
  const gap = letters.length > 1 ? '[-\\s]?' : '-?'
  return new RegExp(`(?:^|[^A-Za-z0-9])${lettersRe}${gap}${esc(m[2])}(?![A-Za-z0-9])`, 'i')
}

/** Every truck (asset) named in a piece of text, in the order found: unit numbers first (longest first), then aliases. */
export function trucksIn(text: string | null | undefined, assets: readonly TruckAsset[]): TruckAsset[] {
  const t = (text ?? '').replace(/&amp;/g, '&')
  if (!t.trim()) return []
  const out: TruckAsset[] = []
  const add = (a: TruckAsset) => { if (!out.some(o => o.id === a.id)) out.push(a) }
  const byLength = [...assets].filter(a => UNIT_SHAPE.test(a.unit_number)).sort((a, b) => b.unit_number.length - a.unit_number.length)
  let rest = t
  for (const a of byLength) {
    const re = unitPattern(a.unit_number)
    if (!re) continue
    const m = rest.match(re)
    if (m) {
      add(a)
      // Blank out what matched so "TT20" is not also read as "T20".
      rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice((m.index ?? 0) + m[0].length)
    }
  }
  for (const a of assets) {
    for (const alias of a.email_aliases ?? []) {
      if (alias?.trim() && new RegExp(`\\b${esc(alias.trim())}\\b`, 'i').test(t)) { add(a); break }
    }
  }
  return out
}

// ── Money ────────────────────────────────────────────────────────────────────

export type ReceiptLine = { qty?: number | null; description?: string | null; part_number?: string | null; unit_cost?: number | null; line_total?: number | null }
export type ToolPick = { lines: number[]; name: string; type: string | null; qty: number; truck: string | null }

const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : null)
const round2 = (n: number) => Math.round(n * 100) / 100

export function lineAmount(l: ReceiptLine): number {
  const total = num(l.line_total)
  if (total != null) return total
  const unit = num(l.unit_cost)
  return unit != null ? unit * (num(l.qty) ?? 1) : 0
}

/**
 * A tool's cost: its line(s) on the receipt plus its share of the tax (tax spread over the lines by amount).
 * A tool printed with no price gets one only when the receipt leaves no doubt: it is the receipt's only line (the receipt
 * total, else the email's amount), or it is the only unpriced line and the subtotal is more than the priced lines (the gap).
 * Otherwise 0 = "no price on the receipt" (the page says so).
 */
export function toolCost(pick: ToolPick, lines: readonly ReceiptLine[], ex: { tax?: unknown; subtotal?: unknown; total?: unknown }, onlyItemOfReceipt: boolean, emailAmount: number | null = null): number {
  const tax = num(ex.tax) ?? 0
  const total = num(ex.total) ?? (emailAmount != null && emailAmount > 0 ? emailAmount : null)
  let own = pick.lines.reduce((s, i) => s + (lines[i - 1] ? lineAmount(lines[i - 1]) : 0), 0)
  if (own <= 0) {
    const priced = lines.reduce((s, l) => s + lineAmount(l), 0)
    if (onlyItemOfReceipt || (lines.length === 1 && priced <= 0 && pick.lines.includes(1))) return total != null && total > 0 ? round2(total) : 0
    const unpriced = lines.map((l, i) => (lineAmount(l) > 0 ? -1 : i + 1)).filter(i => i > 0)
    const sub = num(ex.subtotal) ?? (total != null ? total - tax : null)
    const gap = sub != null ? sub - priced : 0
    if (unpriced.length === 1 && pick.lines.includes(unpriced[0]) && gap > 0.01) own = gap
    else return 0
  }
  const subtotal = num(ex.subtotal) ?? Math.max(lines.reduce((s, l) => s + lineAmount(l), 0), own)
  const share = tax > 0 && subtotal > 0 ? tax * (own / subtotal) : 0
  return round2(own + share)
}

/** "for shop stock", "shop stock", "for the shop": bought for the shop, not a truck. Only used when no truck is named. */
export const SHOP_STOCK = /\bshop\s*stock\b|\bfor\s+(?:the\s+)?shop\b/i

// ── Asking Claude which lines are tools ───────────────────────────────────────

const SYSTEM = `You sort purchase receipts for Rappahannock Petroleum, a fuel-station construction and service company. Field crews buy things with company cards and email the receipt in. Your job: list ONLY the TOOLS on the receipt, the things that stay on a work truck and get used again and again.

TOOLS (list these): hand tools (pliers, wrenches, sockets and socket sets, screwdrivers, nut drivers, hammers, mallets, pry bars, levels, tape measures, utility knives, snips, wire strippers, crimpers, chisels, files, scrapers, caulk guns, trowels, floats, shovels, rakes, digging bars, pipe wrenches, clamps, vises), power tools (drills, impact drivers, grinders, saws, rotary tools, heat guns, vacuums, blowers), their batteries and chargers, drill bits and bit sets, hole saws, extension cords and cord reels, work lights and flashlights, ladders, meters and testers, tool bags, tool boxes, organizers.

NOT TOOLS (never list): blades, discs, sandpaper, wire / eraser / flap wheels and brushes for a drill or grinder, chip brushes and other throw-away paint brushes, and other wear items that get used up; hose clamps, band clamps, worm-gear and pipe clamps (those are parts; a tool clamp is a bar clamp, C-clamp or locking clamp); gloves, safety glasses, vests, hard hats; tape, glue, caulk, sealant, paint, markers, zip ties, fasteners (nuts, bolts, screws, anchors); fittings, pipe, valves, wire, conduit, lumber, concrete, gravel and every other job material or part; fuel, oil, DEF and other fluids; wipes, towels, rags, trash bags, cleaners; food, drinks, phone chargers and cables; services, rentals, labor, delivery, fees.

Receipts often print one item on two lines: a short line with the price and a longer description line with no price (or the other way round). Put both line numbers on the one tool. Name each tool the way a person would say it, brand first when it is printed, e.g. "Milwaukee 6-in-1 combination pliers", "Husky 20-pc SAE/metric ratcheting wrench set". Store codes for brands: MKE = Milwaukee, DW = DeWalt, KLN = Klein, RYO = Ryobi; Husky and HDX are Home Depot's own brands. The name is only the tool: never put a truck or unit number, store number, site, job, card code (TEC, HDP, LWS, CC) or the store's name in it. When a line is cut off ("SHOCKWAVE IM <A>"), name only what the printed words make plain (e.g. "Milwaukee Shockwave impact-duty bits"); never guess a bigger or different tool than the price fits (a $30 line is not a drill or an impact driver). qty = how many of that tool. type = the closest name from the type list, or null when none fits. If the email names more than one truck, set truck to the unit it was for when the email says so, "ALL" when it was bought for every truck named, else null. When the receipt has no lines at all, you may list a tool the email subject names, with lines = []. If there are no tools, return an empty list. Record the answer with record_tools.`

const TOOL: Anthropic.Tool = {
  name: 'record_tools',
  description: 'Record the tools on this receipt (only tools).',
  input_schema: {
    type: 'object',
    properties: {
      tools: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            lines: { type: 'array', items: { type: 'integer' }, description: 'Receipt line numbers this tool is printed on (1-based, as shown).' },
            name: { type: 'string', description: 'Plain name of the tool, brand first if printed.' },
            type: { type: ['string', 'null'], description: 'Closest type from the list, copied exactly, or null.' },
            qty: { type: 'number', description: 'How many of this tool.' },
            truck: { type: ['string', 'null'], description: 'Only when the email names several trucks: the unit it was for, "ALL", or null.' },
          },
          required: ['lines', 'name', 'type', 'qty', 'truck'],
        },
      },
    },
    required: ['tools'],
  },
}

async function askClaude(prompt: string, companyId: string, ref: string, admin: Admin): Promise<{ picks: ToolPick[]; model: string }> {
  const client = new Anthropic()
  const call = (model: string) => client.messages.create({
    model, max_tokens: 1500,
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    tools: [TOOL], tool_choice: { type: 'tool', name: TOOL.name },
    messages: [{ role: 'user', content: prompt }],
  })
  let res: Anthropic.Message
  try { res = await call(MODEL) }
  catch (e) {
    if (/not_found|model/i.test((e as Error).message) && !isOutOfCredit(e) && MODEL !== FALLBACK_MODEL) res = await call(FALLBACK_MODEL)
    else throw e
  }
  await logClaudeUsage({ feature: 'truck_tools', model: res.model, usage: res.usage, companyId, ref, admin })
  const block = res.content.find(b => b.type === 'tool_use') as Anthropic.ToolUseBlock | undefined
  const raw = (block?.input as { tools?: unknown })?.tools
  const picks: ToolPick[] = (Array.isArray(raw) ? raw : []).flatMap((t: Record<string, unknown>) => {
    const name = typeof t.name === 'string' ? t.name.trim().slice(0, 200) : ''
    if (!name) return []
    const lines = Array.isArray(t.lines) ? (t.lines as unknown[]).map(Number).filter(n => Number.isInteger(n) && n > 0) : []
    const qty = typeof t.qty === 'number' && t.qty > 0 && t.qty < 1000 ? t.qty : 1
    return [{ name, lines, qty, type: typeof t.type === 'string' ? t.type : null, truck: typeof t.truck === 'string' ? t.truck : null }]
  })
  return { picks, model: res.model }
}

// ── The pass ─────────────────────────────────────────────────────────────────

type Doc = {
  id: string; company_id: string; subject: string | null; sender: string | null; sender_email: string | null
  received_at: string; vendor: string | null; document_date: string | null
  extracted: { lines?: ReceiptLine[]; tax?: number | null; subtotal?: number | null; total?: number | null; vendor?: string | null; po_or_job?: string | null; document_date?: string | null } | null
  attachments?: unknown
}

export type ToolScanResult = { checked: number; withTools: number; tools: number; waiting: number; skipped: Record<string, number>; errors: string[]; stoppedForCredit?: boolean }

const REPLY = /^\s*(?:(?:re|fwd?|fw)\s*:\s*)+/i
const AMOUNT = /^\s*(-?)\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/
/**
 * Which copy of a receipt emailed more than once is kept ("39.70-TEC stop rust…" and "39.70-stop rust…", or a second email
 * that adds the truck). Copies are given as the trucks their subjects name. The copy naming the most trucks wins when every
 * other copy's trucks are part of it (none named counts as part of any); the first one sent wins a tie. Copies naming
 * different trucks ("…TOOL STOCK Q17" and "…TOOL STOCK O15") were meant for both: null, keep them all.
 */
/** SHA-256 of each stored attachment's bytes, sorted and joined; null when there are none or one can't be read. */
async function filesHash(admin: ReturnType<typeof createAdminClient>, attachments: unknown): Promise<string | null> {
  if (!Array.isArray(attachments) || !attachments.length) return null
  const out: string[] = []
  for (const a of attachments) {
    const path = a && typeof a === 'object' ? (a as { path?: unknown }).path : null
    if (typeof path !== 'string' || !path) return null
    const { data, error } = await admin.storage.from(INBOX_BUCKET).download(path)
    if (error || !data) return null
    out.push(createHash('sha256').update(Buffer.from(await data.arrayBuffer())).digest('hex'))
  }
  return out.sort().join(',')
}

/** The attached files as "size/type", sorted: two emails carrying the very same photo or PDF give the same key. '' = none. */
export const filesKey = (attachments: unknown) => (Array.isArray(attachments)
  ? attachments.map(a => (a && typeof a === 'object' ? `${(a as { size?: unknown }).size ?? ''}/${(a as { mime?: unknown }).mime ?? ''}` : ''))
    .filter(k => /^\d+\//.test(k)).sort().join(',')
  : '')

export function keptCopy<T extends { id: string; received_at: string; units: string[] }>(copies: readonly T[]): T | null {
  const widest = [...copies].sort((a, b) => b.units.length - a.units.length || Date.parse(a.received_at) - Date.parse(b.received_at) || a.id.localeCompare(b.id))[0]
  if (!widest) return null
  return copies.every(c => c.units.every(u => widest.units.includes(u))) ? widest : null
}

/** The subject with any Re:/Fwd: and the leading amount taken off, so the amount is never read as a unit number. */
export const subjectWithoutAmount = (s: string) => s.replace(REPLY, '').replace(AMOUNT, ' ').trim()
/** "Return" / "refund" in the subject: a return receipt, whatever sign the amount has. */
const RETURN_WORDS = /\brefund(?:ed)?\b|\breturn(?:ed|s)?\b(?!\s+trip)/i
/**
 * The amount at the front of the subject. Only a LEADING minus makes it a return: "42.10-HDP-R18 digging bar" and
 * "116.39- TEC- 28890- ..." use the dash as a separator (181 receipts were skipped as returns before 12/14/26).
 */
export const subjectAmount = (s: string) => {
  const m = s.replace(REPLY, '').match(AMOUNT)
  if (!m) return null
  const n = Number(`${m[2].replace(/,/g, '')}.${m[3] ?? '0'}`)
  return m[1] === '-' ? -n : n
}
const html = (s: string | null | undefined) => (s ?? '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim()
const money = (n: number | null | undefined) => (n == null ? '?' : `$${n.toFixed(2)}`)

/**
 * Read receipts for tools.
 * @param opts.limit     receipts per call (each is one quick Claude read)
 * @param opts.docIds    read just these (a re-read; their old auto rows are replaced)
 * @param opts.budgetMs  stop starting new reads after this long (the route has 60 s)
 */
export async function scanReceiptsForTools(opts: { limit?: number; docIds?: string[]; budgetMs?: number; concurrency?: number } = {}): Promise<ToolScanResult> {
  const admin = createAdminClient()
  const started = Date.now()
  const budget = opts.budgetMs ?? 40_000
  const out: ToolScanResult = { checked: 0, withTools: 0, tools: 0, waiting: 0, skipped: {}, errors: [] }
  const skip = (why: string) => { out.skipped[why] = (out.skipped[why] ?? 0) + 1 }

  let q = admin.from('billing_inbox_documents')
    .select('id, company_id, subject, sender, sender_email, received_at, vendor, document_date, extracted, attachments')
    .in('inbox', RECEIPT_INBOXES as unknown as string[])
    .eq('extract_status', 'done')
  if (opts.docIds?.length) q = q.in('id', opts.docIds)
  else q = q.is('tools_scanned_at', null).order('received_at', { ascending: false }).limit(opts.limit ?? 12)
  const { data: docsRaw, error } = await q
  if (error) throw new Error(error.message)
  const docs = (docsRaw ?? []) as Doc[]
  if (!docs.length) return out

  const companyIds = [...new Set(docs.map(d => d.company_id))]
  const ids = docs.map(d => d.id)
  const yearAgo = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10)
  const [{ data: assets }, { data: types }, { data: expenses }, { data: usual }, { data: handLogged }] = await Promise.all([
    admin.from('assets').select('id, company_id, unit_number, email_aliases, assigned_profile_id, status').in('company_id', companyIds),
    admin.from('asset_tool_types').select('id, company_id, name, kind, repeat_window_months').in('company_id', companyIds).eq('is_active', true),
    admin.from('expenses').select('id, source_document_id, asset_id, receipt_url, submitter_name, submitter_email, submitted_by').in('source_document_id', ids),
    // Each buyer's usual truck = the truck their receipts name most over the last year.
    admin.from('expenses').select('company_id, submitter_email, asset_id').in('company_id', companyIds).not('asset_id', 'is', null).not('submitter_email', 'is', null).gte('expense_date', yearAgo).limit(5000),
    admin.from('asset_tool_items').select('expense_id').not('expense_id', 'is', null).is('source_document_id', null),
  ])
  const expenseByDoc = new Map((expenses ?? []).map(e => [e.source_document_id as string, e]))
  const handLoggedExpense = new Set((handLogged ?? []).map(r => r.expense_id as string))
  const usualCount = new Map<string, Map<string, number>>()
  for (const r of usual ?? []) {
    const k = `${r.company_id}|${(r.submitter_email as string).toLowerCase()}`
    const m = usualCount.get(k) ?? new Map<string, number>()
    m.set(r.asset_id as string, (m.get(r.asset_id as string) ?? 0) + 1)
    usualCount.set(k, m)
  }
  const submitters = new Map<string, Submitter>()

  /** The buyer's truck to offer when the email names none: the truck assigned to their login, else the one they name most. */
  const suggestFor = (companyId: string, who: Submitter): string | null => {
    const assigned = (assets ?? []).find(a => a.company_id === companyId && who.profileId && a.assigned_profile_id === who.profileId && a.status !== 'retired')
    if (assigned) return assigned.id
    const counts = who.email ? usualCount.get(`${companyId}|${who.email.toLowerCase()}`) : undefined
    if (!counts) return null
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1])
    const total = sorted.reduce((s, [, n]) => s + n, 0)
    return sorted[0] && sorted[0][1] >= 2 && sorted[0][1] / total >= 0.5 ? sorted[0][0] : null
  }

  const markRead = (docId: string, scan: Record<string, unknown>) =>
    admin.from('billing_inbox_documents').update({ tools_scanned_at: new Date().toISOString(), tools_scan: scan }).eq('id', docId)

  let creditOut = false
  const readOne = async (d: Doc) => {
    out.checked++
    const subject = html(d.subject)
    const ex = d.extracted ?? {}
    const lines = (Array.isArray(ex.lines) ? ex.lines : []).slice(0, 80)
    const exp = expenseByDoc.get(d.id)
    const amt = subjectAmount(subject)

    if (amt === 0) { skip('$0 packing slip'); await markRead(d.id, { skipped: '$0 packing slip' }); return }
    if ((amt != null && amt < 0) || RETURN_WORDS.test(subject)) { skip('return / credit'); await markRead(d.id, { skipped: 'return / credit' }); return }
    if (exp && handLoggedExpense.has(exp.id)) { skip('already logged by hand'); await markRead(d.id, { skipped: 'already logged by hand' }); return }
    if (!lines.length && !subject) { skip('nothing to read'); await markRead(d.id, { skipped: 'nothing to read' }); return }
    // A receipt that just came in becomes an expense on the extract tick: wait (up to 2 hours) so the tool gets its link.
    if (!exp && !opts.docIds?.length && Date.now() - Date.parse(d.received_at) < 2 * 3_600_000) { out.checked--; skip('waiting for its expense'); return }
    // "Re: 21.17 HDP O15 wire strippers" = a reply about a receipt already read, never a second purchase.
    if (REPLY.test(d.subject ?? '')) {
      const base = (d.subject ?? '').replace(REPLY, '').trim()
      // "Fwd: 337.79 TEC SU-10335" matches "337.79-TEC-SU-10335": spaces and dashes between words are not compared.
      const pattern = base.replace(/[%_\\]/g, '\\$&').split(/[\s-]+/).filter(Boolean).join('%')
      const { data: orig } = pattern ? await admin.from('billing_inbox_documents').select('id, subject').eq('company_id', d.company_id)
        .in('inbox', RECEIPT_INBOXES as unknown as string[]).ilike('subject', pattern).neq('id', d.id).limit(1) : { data: null }
      if (orig?.length) { skip('reply to a receipt on file'); await markRead(d.id, { skipped: 'reply to a receipt on file' }); return }
    }

    const companyAssets = (assets ?? []).filter(a => a.company_id === d.company_id) as (TruckAsset & { status: string | null })[]

    // The same receipt emailed twice: the very same attached file(s) (same bytes, by SHA-256), same sender, total to the cent
    // and number of lines, sent within two weeks. Header data alone can be forged; the file can't be matched without having it.
    // Two different photos of one receipt are left as two receipts. One copy keeps the tools (keptCopy); the rest are skipped
    // and what they filed is cleared, except rows a person moved or set aside.
    const total = num(ex.total)
    const files = filesKey(d.attachments)
    if (files && total != null && total > 0 && lines.length && d.sender_email) {
      const t0 = Date.parse(d.received_at)
      const { data: twinsRaw } = await admin.from('billing_inbox_documents').select('id, subject, received_at, extracted, attachments')
        .eq('company_id', d.company_id).in('inbox', RECEIPT_INBOXES as unknown as string[]).eq('extract_status', 'done')
        .ilike('sender_email', d.sender_email.replace(/[%_\\]/g, '\\$&')).neq('id', d.id)
        .gte('received_at', new Date(t0 - 14 * 86_400_000).toISOString()).lte('received_at', new Date(t0 + 14 * 86_400_000).toISOString())
      const sameSize = (twinsRaw ?? []).filter(t => {
        const e = (t.extracted ?? {}) as { total?: unknown; lines?: unknown }
        return filesKey(t.attachments) === files && num(e.total) === total && Array.isArray(e.lines) && e.lines.length === lines.length
      })
      // Then the file contents themselves (SHA-256 of the stored bytes): a copy is only a twin if it carries the very same file.
      const mine = sameSize.length ? await filesHash(admin, d.attachments) : null
      const twins = mine
        ? (await Promise.all(sameSize.map(async t => ((await filesHash(admin, t.attachments)) === mine ? t : null)))).filter(t => t !== null)
        : []
      if (twins.length) {
        const unitsOf = (subj: string | null) => trucksIn(subjectWithoutAmount(html(subj)), companyAssets).map(a => a.id)
        const copies = [{ id: d.id, received_at: d.received_at, units: unitsOf(d.subject) },
          ...twins.map(t => ({ id: t.id as string, received_at: t.received_at as string, units: unitsOf(t.subject as string) }))]
        const kept = keptCopy(copies)
        if (kept) {
          const dropped = copies.filter(c => c.id !== kept.id).map(c => c.id)
          await admin.from('asset_tool_items').delete().in('source_document_id', dropped).is('created_by', null)
            .or('truck_source.is.null,truck_source.not.in.(office,not_truck)')
          await admin.from('billing_inbox_documents').update({ tools_scanned_at: new Date().toISOString(), tools_scan: { skipped: 'same receipt sent twice', kept: kept.id } })
            .in('id', dropped.filter(id => id !== d.id))
          if (kept.id !== d.id) { skip('same receipt sent twice'); await markRead(d.id, { skipped: 'same receipt sent twice', kept: kept.id }); return }
        }
      }
    }

    // The amount at the front is never a unit: "337.79-TEC-SU-10335" is not truck 337.
    let trucks = trucksIn(subjectWithoutAmount(subject), companyAssets)
    let truckSource: 'subject' | 'receipt' | 'expense' | null = trucks.length ? 'subject' : null
    if (!trucks.length) { trucks = trucksIn(ex.po_or_job, companyAssets); if (trucks.length) truckSource = 'receipt' }
    if (!trucks.length && exp?.asset_id) {
      const a = companyAssets.find(x => x.id === exp.asset_id)
      if (a) { trucks = [a]; truckSource = 'expense' }
    }

    const companyTypes = (types ?? []).filter(t => t.company_id === d.company_id && t.kind === 'tool')
    const prompt = [
      `Email subject: ${subject || '(none)'}`,
      `Sent by: ${d.sender ?? d.sender_email ?? 'unknown'}`,
      `Store: ${html(ex.vendor ?? d.vendor) || 'unknown'}`,
      trucks.length > 1 ? `Trucks named in the email: ${trucks.map(t => t.unit_number).join(', ')}` : null,
      ex.po_or_job ? `PO / job box on the receipt: ${ex.po_or_job}` : null,
      `Tool types: ${companyTypes.map(t => t.name).join('; ')}`,
      '',
      lines.length ? 'Receipt lines:' : 'The receipt has no readable lines.',
      ...lines.map((l, i) => `${i + 1}. qty ${l.qty ?? '?'} | ${l.line_total != null ? money(l.line_total) : l.unit_cost != null ? `${money(l.unit_cost)} each` : 'no price'} | ${(l.description ?? '').slice(0, 160)}${l.part_number ? ` | #${l.part_number}` : ''}`),
    ].filter(x => x != null).join('\n')

    let picks: ToolPick[]
    let model: string
    try {
      ({ picks, model } = await askClaude(prompt, d.company_id, d.id, admin))
    } catch (e) {
      if (isOutOfCredit(e)) { creditOut = true; return }
      out.errors.push(`${d.id} (${subject.slice(0, 50)}): ${(e as Error).message}`)
      return
    }

    // Every read replaces what an earlier read filed for this receipt (a re-read can find fewer or no tools), but never a
    // row a person moved, set aside or changed.
    await admin.from('asset_tool_items').delete().eq('source_document_id', d.id).is('created_by', null)
      .or('truck_source.is.null,truck_source.not.in.(office,not_truck)')
    if (!picks.length) { await markRead(d.id, { tools: 0, model }); return }
    out.withTools++

    const key = `${d.company_id}|${(exp?.submitter_email ?? d.sender_email ?? '').toLowerCase()}`
    let who = submitters.get(key)
    if (!who) {
      who = exp?.submitter_email
        ? { profileId: exp.submitted_by ?? null, name: exp.submitter_name ?? null, email: exp.submitter_email } as Submitter
        : await resolveSubmitter(admin as never, d.company_id, d.sender_email, d.sender)
      submitters.set(key, who)
    }
    const purchasedOn = plausibleDate(ex.document_date && /^\d{4}-\d{2}-\d{2}/.test(ex.document_date) ? ex.document_date.slice(0, 10) : d.document_date, d.received_at)
    const vendor = html(ex.vendor ?? d.vendor) || null
    const shopStock = !trucks.length && SHOP_STOCK.test(subject)
    const suggested = trucks.length || shopStock ? null : suggestFor(d.company_id, who)
    const recent = Date.now() - Date.parse(d.received_at) < 3 * 86_400_000

    const rows: Record<string, unknown>[] = []
    picks.forEach((p, i) => {
      const cost = toolCost(p, lines, ex, picks.length === 1 && lines.length === 0, amt)
      const receiptText = p.lines.map(n => lines[n - 1]?.description).filter(Boolean).join(' / ').slice(0, 400) || null
      const type = companyTypes.find(t => t.name.toLowerCase() === (p.type ?? '').toLowerCase())
      // "(other)" types are catch-alls: comparing two different hand tools as repeats would be wrong, so match those by name.
      const typeId = type && !/\(other\)/i.test(type.name) ? type.id : null
      const named = p.truck && p.truck !== 'ALL' ? trucks.find(t => t.unit_number.toUpperCase() === p.truck!.toUpperCase()) : null
      const targets: (TruckAsset | null)[] = trucks.length === 0 ? [null] : named ? [named] : trucks.length === 1 ? [trucks[0]] : trucks
      const share = targets.length
      for (const t of targets) {
        rows.push({
          company_id: d.company_id,
          asset_id: t?.id ?? null,
          suggested_asset_id: t ? null : suggested,
          truck_source: t ? truckSource : shopStock ? 'not_truck' : null,
          type_id: typeId,
          item_name: p.name,
          kind: 'tool',
          quantity: Math.max(0.01, round2(p.qty / share)),
          total_cost: round2(cost / share),
          purchased_on: purchasedOn,
          vendor,
          receipt_url: exp?.receipt_url ?? null,
          expense_id: exp?.id ?? null,
          status: shopStock ? 'removed' : 'on_truck',
          submitter_name: who.name,
          submitter_email: who.email,
          source_document_id: d.id,
          source_key: share > 1 ? `${i + 1}:${t?.unit_number}` : String(i + 1),
          receipt_text: receiptText,
          notes: `From the receipt emailed ${purchasedOn}: "${subject.slice(0, 140)}"${share > 1 ? ` (split ${share} ways)` : ''}${shopStock ? ' (shop stock: set aside by itself)' : ''}`,
          _window: type?.repeat_window_months ?? DEFAULT_REPEAT_WINDOW_MONTHS,
          _unit: t?.unit_number ?? null,
        })
      }
    })

    for (const r of rows) {
      const { _window, _unit, ...row } = r as Record<string, unknown> & { _window: number; _unit: string | null }
      const { data: saved, error: insErr } = await admin.from('asset_tool_items').insert(row).select('id').single()
      if (insErr) {
        if (/duplicate key|unique/i.test(insErr.message)) continue
        out.errors.push(`${d.id} ${row.item_name}: ${insErr.message}`)
        continue
      }
      out.tools++
      if (!row.asset_id) { if (!shopStock) out.waiting++; continue }
      // A new purchase (not the catch-up over old receipts) that repeats one inside the watch window tells management.
      if (recent && _window > 0 && _unit) {
        const repeats = await loadRepeatsForNewItem(admin, {
          assetId: row.asset_id as string, typeId: row.type_id as string | null, itemName: row.item_name as string,
          purchasedOn: row.purchased_on as string, windowMonths: _window, excludeId: saved.id,
        })
        if (repeats.length) {
          await notifyRepeatToolPurchase(admin, d.company_id, {
            assetId: row.asset_id as string, unitNumber: _unit, itemName: row.item_name as string, windowMonths: _window,
            newCost: row.total_cost as number, newDate: row.purchased_on as string, previous: repeats,
          })
        }
      }
    }
    await markRead(d.id, { tools: picks.length, rows: rows.length, trucks: trucks.map(t => t.unit_number), truck_source: truckSource, model })
  }

  // A few at a time, inside the time budget.
  const queue = [...docs]
  const workers = Array.from({ length: Math.max(1, Math.min(opts.concurrency ?? 4, 8)) }, async () => {
    while (queue.length && !creditOut && Date.now() - started < budget) {
      const d = queue.shift()!
      try { await readOne(d) } catch (e) { out.errors.push(`${d.id}: ${(e as Error).message}`) }
    }
  })
  await Promise.all(workers)
  if (creditOut) { out.stoppedForCredit = true; await noteOutOfCredit('truck tools from receipts') }
  else if (out.checked > 0 && out.errors.length < out.checked) await clearOutOfCredit()
  return out
}

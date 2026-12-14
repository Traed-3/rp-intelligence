// Claude usage per call (Trae, 12/10/26). Every place the app asks Claude calls logClaudeUsage after the answer
// arrives, so Settings -> AI usage can show which part of the app spends the credit. Never throws: a failed log
// must never break a read or an answer.
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'

/** The parts of the app that call Claude. Keys are stored in ai_usage.feature and never change. */
export const AI_FEATURES = {
  rp_assist: { label: 'RP Assist', desc: 'The chat assistant, every look-up round counted' },
  tank_chart: { label: 'Tank chart reader', desc: 'Reads uploaded tank charts into tables' },
  service_ticket: { label: 'Service ticket reader', desc: 'Reads the tickets emailed to rpinvoicing' },
  billing_doc: { label: 'Vendor bill & receipt reader', desc: 'Reads invoices, packing slips and receipts emailed in' },
  receipt_scan: { label: 'Receipt photo reader', desc: 'Fills the expense form from a receipt photo' },
  receipt_card: { label: 'Receipt card lookup', desc: 'Reads which card paid, for the card list' },
  field_ticket: { label: 'Field ticket reader', desc: 'Reads construction crew tickets for a job' },
  site_aerial: { label: 'Site picture scan', desc: 'Finds the store, canopy and tank pad on the aerial picture' },
  vendor_web_search: { label: 'Vendor web search', desc: 'Vendors by Area: finds concrete, disposal and vac truck vendors online near a site' },
  truck_tools: { label: 'Truck tools from receipts', desc: 'Picks the tools out of the receipts emailed to Construction Receipts for each truck\'s list' },
} as const
export type AiFeature = keyof typeof AI_FEATURES

export function featureLabel(key: string): string {
  return (AI_FEATURES as Record<string, { label: string }>)[key]?.label ?? key
}

/** List prices in dollars per million tokens (Anthropic, 12/2026). Cache reads bill at 0.1x input, 5-minute cache writes at 1.25x. */
const PRICES: { match: RegExp; input: number; output: number; label: string }[] = [
  { match: /opus-5-5/, input: 4, output: 20, label: 'Opus 5.5' },
  { match: /opus-5(?!-\d)/, input: 5, output: 25, label: 'Opus 5' },
  { match: /opus-4-8/, input: 5, output: 25, label: 'Opus 4.8' },
  { match: /sonnet-5-5/, input: 2, output: 10, label: 'Sonnet 5.5' },
  { match: /sonnet-5(?!-\d)/, input: 2, output: 10, label: 'Sonnet 5' },
  { match: /sonnet-4-6/, input: 3, output: 15, label: 'Sonnet 4.6' },
  { match: /haiku-5-5/, input: 0.5, output: 2.5, label: 'Haiku 5.5' },
  { match: /haiku-4-5/, input: 1, output: 5, label: 'Haiku 4.5' },
]
/** Unknown model: priced as Opus so the page never understates. */
const UNKNOWN = { input: 5, output: 25 }
/** Anthropic's web search tool: $10 per 1,000 searches, on top of the tokens its results add. */
const WEB_SEARCH_EACH = 0.01

export function modelLabel(model: string): string {
  return PRICES.find(p => p.match.test(model))?.label ?? model
}

export type ClaudeUsage = {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
  /** Server tools the answer ran (web search is billed per search) */
  server_tool_use?: { web_search_requests?: number | null } | null
}

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0)

/** Estimated cost of one answer in dollars at list price. */
export function costOf(model: string, usage: ClaudeUsage | null | undefined): number {
  const p = PRICES.find(x => x.match.test(model)) ?? UNKNOWN
  const u = usage ?? {}
  const dollars = (n(u.input_tokens) * p.input
    + n(u.output_tokens) * p.output
    + n(u.cache_read_input_tokens) * p.input * 0.1
    + n(u.cache_creation_input_tokens) * p.input * 1.25) / 1_000_000
    + n(u.server_tool_use?.web_search_requests) * WEB_SEARCH_EACH
  return Math.round(dollars * 1_000_000) / 1_000_000
}

export type UsageLog = {
  feature: AiFeature
  /** The model that answered (response.model), else the one asked for. */
  model: string | null | undefined
  usage: ClaudeUsage | null | undefined
  companyId?: string | null
  userId?: string | null
  /** The record the call was about (ticket, chart, document id), for tracing a costly read. */
  ref?: string | null
  /** An admin client already open in the caller; one is made when left out. */
  admin?: SupabaseClient
}

export async function logClaudeUsage(log: UsageLog): Promise<void> {
  try {
    const model = (log.model || 'unknown').slice(0, 80)
    const u = log.usage ?? {}
    const db = log.admin ?? createAdminClient()
    await db.from('ai_usage').insert({
      feature: log.feature,
      model,
      input_tokens: n(u.input_tokens),
      output_tokens: n(u.output_tokens),
      cache_read_tokens: n(u.cache_read_input_tokens),
      cache_write_tokens: n(u.cache_creation_input_tokens),
      cost_usd: costOf(model, u),
      company_id: log.companyId ?? null,
      user_id: log.userId ?? null,
      ref: log.ref ? String(log.ref).slice(0, 200) : null,
    })
  } catch {
    // Logging is best effort.
  }
}

export type UsageRollupRow = {
  day: string; feature: string; model: string; calls: number
  input_tokens: number; output_tokens: number; cache_read_tokens: number; cache_write_tokens: number; cost_usd: number
}

export type UsageSummary = {
  total: { calls: number; cost: number; input: number; output: number }
  byFeature: { feature: string; label: string; desc: string; calls: number; cost: number; input: number; output: number; cacheRead: number; share: number; models: string[] }[]
  byModel: { model: string; label: string; calls: number; cost: number }[]
  byDay: { day: string; calls: number; cost: number }[]
}

/** Pure: turn the database roll-up into the page's tables. */
export function summarizeUsage(rows: UsageRollupRow[]): UsageSummary {
  const num = (v: unknown) => Number(v) || 0
  const total = { calls: 0, cost: 0, input: 0, output: 0 }
  const feat = new Map<string, UsageSummary['byFeature'][number]>()
  const mod = new Map<string, UsageSummary['byModel'][number]>()
  const day = new Map<string, UsageSummary['byDay'][number]>()
  for (const r of rows) {
    const calls = num(r.calls), cost = num(r.cost_usd), input = num(r.input_tokens), output = num(r.output_tokens)
    total.calls += calls; total.cost += cost; total.input += input; total.output += output
    const meta = (AI_FEATURES as Record<string, { label: string; desc: string }>)[r.feature]
    const f = feat.get(r.feature) ?? { feature: r.feature, label: meta?.label ?? r.feature, desc: meta?.desc ?? '', calls: 0, cost: 0, input: 0, output: 0, cacheRead: 0, share: 0, models: [] }
    f.calls += calls; f.cost += cost; f.input += input; f.output += output; f.cacheRead += num(r.cache_read_tokens)
    const ml = modelLabel(r.model)
    if (!f.models.includes(ml)) f.models.push(ml)
    feat.set(r.feature, f)
    const m = mod.get(ml) ?? { model: r.model, label: ml, calls: 0, cost: 0 }
    m.calls += calls; m.cost += cost
    mod.set(ml, m)
    const d = day.get(String(r.day)) ?? { day: String(r.day), calls: 0, cost: 0 }
    d.calls += calls; d.cost += cost
    day.set(String(r.day), d)
  }
  const byFeature = [...feat.values()].map(f => ({ ...f, share: total.cost > 0 ? f.cost / total.cost : 0 })).sort((a, b) => b.cost - a.cost || b.calls - a.calls)
  return {
    total,
    byFeature,
    byModel: [...mod.values()].sort((a, b) => b.cost - a.cost),
    byDay: [...day.values()].sort((a, b) => b.day.localeCompare(a.day)),
  }
}

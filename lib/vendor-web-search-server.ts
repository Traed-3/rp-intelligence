/**
 * The web search behind Vendors by Area's "Search the web" button (rules in lib/vendor-web-search.ts).
 * Claude with Anthropic's web search tool looks for vendors near the place, then hands the list back through the
 * record_vendors tool. Each search is logged under AI_FEATURES.vendor_web_search (tokens + $10 per 1,000 searches).
 */
import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { logClaudeUsage } from '@/lib/ai-usage'
import type { AreaType } from '@/lib/vendor-area'
import type { Place } from '@/lib/vendor-lookup'
import { WEB_SEARCH_SYSTEM, cleanWebVendors, recordVendorsTool, webSearchPrompt, type WebVendor } from '@/lib/vendor-web-search'

// Claude Opus 5.5 by default; VENDOR_SEARCH_MODEL in Vercel overrides it without a code change.
const MODEL = process.env.VENDOR_SEARCH_MODEL || 'claude-opus-5-5'
// If the model declines on safety grounds, the API re-runs the request on this one inside the same call.
const FALLBACK_MODEL = process.env.VENDOR_SEARCH_FALLBACK_MODEL || 'claude-opus-4-8'
/** Searches Claude may run for one press of the button. */
const MAX_SEARCHES = 8
/** Requests for one press: the first, any "keep going" after a long search turn, and one reminder to hand the list back. */
const MAX_ROUNDS = 5

/** A plain-English reason the search could not finish, safe to show the person. */
export class VendorSearchError extends Error {}

export type VendorSearchRun = { vendors: WebVendor[]; note: string; searches: number }

export async function searchWebVendors(opts: {
  type: AreaType
  place: Place
  /** Vendors of this kind already on file near here (left out of the search) */
  skip: string[]
  companyId: string
  userId: string
  admin: SupabaseClient
}): Promise<VendorSearchRun> {
  const { type, place, skip, companyId, userId, admin } = opts
  const client = new Anthropic()
  const tools: Anthropic.Beta.BetaToolUnion[] = [
    { type: 'web_search_20260209', name: 'web_search', max_uses: MAX_SEARCHES },
    recordVendorsTool(type),
  ]
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: webSearchPrompt(type, place, skip) }]
  let searches = 0
  let reminded = false

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-06-01'],
      fallbacks: [{ model: FALLBACK_MODEL }],
      system: [{ type: 'text', text: WEB_SEARCH_SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools,
      messages,
    })
    await logClaudeUsage({ feature: 'vendor_web_search', model: res.model, usage: res.usage, companyId, userId, ref: `${type} · ${place.label}`, admin })
    searches += res.usage.server_tool_use?.web_search_requests ?? 0

    if (res.stop_reason === 'refusal') throw new VendorSearchError('The web search was declined for this place. Try a nearby town instead.')
    const call = res.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use' && b.name === 'record_vendors')
    if (call) return { ...cleanWebVendors(call.input, type), searches }

    // Pass the turn back unchanged. A long search turn pauses (pause_turn) and picks up where it left off when sent back.
    messages.push({ role: 'assistant', content: res.content })
    if (res.stop_reason === 'pause_turn') continue
    if (reminded) break
    reminded = true
    messages.push({ role: 'user', content: 'Call record_vendors now with what you found. An empty list is fine.' })
  }
  throw new VendorSearchError('The web search did not finish. Try again in a minute.')
}

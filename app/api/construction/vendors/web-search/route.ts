import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canReadConstruction, canUseConcreteLookup } from '@/lib/construction'
import { CREDIT_USER_MESSAGE, clearOutOfCredit, isOutOfCredit, noteOutOfCredit } from '@/lib/anthropic-credit'
import { IS_DEMO } from '@/lib/demo'
import { geocodeVendor, milesBetween, resolvePlace } from '@/lib/vendor-lookup'
import { parseAreaType } from '@/lib/vendor-area'
import { WEB_RADIUS_MI, categoryOf, findOnFile, sortHits, type WebSearchResult, type WebVendorHit } from '@/lib/vendor-web-search'
import { VendorSearchError, searchWebVendors } from '@/lib/vendor-web-search-server'

/**
 * POST { q, type } -> vendors found on the web near that place (Vendors by Area, "Search the web").
 * Anyone who can open the lookup may search (the crews use it from the phone); saving one is the office's (save action).
 * The place is worked out again here from what was typed, never taken from the browser.
 */

// A web search turn with several look-ups can run a minute or two.
export const maxDuration = 300

export async function POST(request: NextRequest) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: IS_DEMO ? 'Web search is turned off in this public demo.' : 'Web search is not set up yet (missing ANTHROPIC_API_KEY).' }, { status: 503 })
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 })
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile || !canUseConcreteLookup(profile)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  if (canReadConstruction(profile)) {
    const { data: block } = await admin.from('profile_module_blocks').select('module').eq('profile_id', user.id).eq('module', 'construction').maybeSingle()
    if (block) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  }

  const body = await request.json().catch(() => ({})) as { q?: unknown; type?: unknown }
  const q = (typeof body.q === 'string' ? body.q : '').trim().slice(0, 120)
  const type = parseAreaType(typeof body.type === 'string' ? body.type : '')
  if (!q) return NextResponse.json({ error: 'Type a site number, an address or a city first.' }, { status: 400 })
  const place = await resolvePlace(admin, profile.company_id, q)
  if (!place) return NextResponse.json({ error: `Could not place "${q}" on the map. Try the site number or a city and state.` }, { status: 400 })

  // Everything on file (any kind, active or not) to spot the ones we already have; this kind's near ones are left out of the search.
  const { data: onFileRows } = await admin.from('con_vendors').select('id, name, category, city, lat, lng').eq('company_id', profile.company_id).limit(5000)
  const onFile = (onFileRows ?? []) as { id: string; name: string; category: string | null; city: string | null; lat: number | null; lng: number | null }[]
  const reach = WEB_RADIUS_MI[type] * 1.5
  const skip = onFile
    .filter(v => v.category === categoryOf(type) && v.lat != null && v.lng != null && milesBetween(place, { lat: v.lat, lng: v.lng }) <= reach)
    .map(v => (v.city ? `${v.name} (${v.city})` : v.name))

  try {
    const run = await searchWebVendors({ type, place, skip, companyId: profile.company_id, userId: profile.id, admin })
    await clearOutOfCredit()
    // Place each one on the map for the miles (a few at a time: the free geocoder asks for a light touch).
    const hits: WebVendorHit[] = []
    for (let i = 0; i < run.vendors.length; i += 3) {
      hits.push(...await Promise.all(run.vendors.slice(i, i + 3).map(async v => {
        const spot = await geocodeVendor({ address: v.address || null, city: v.city || null, state: v.state || null, zip: v.zip || null })
        return {
          ...v,
          lat: spot?.lat ?? null,
          lng: spot?.lng ?? null,
          miles: spot ? Math.round(milesBetween(place, spot) * 10) / 10 : null,
          onFile: findOnFile(v, onFile),
        }
      })))
    }
    const result: WebSearchResult = { place: place.label, vendors: sortHits(hits), note: run.note, searches: run.searches }
    return NextResponse.json(result)
  } catch (e) {
    console.error('[vendor-web-search]', e)
    if (e instanceof VendorSearchError) return NextResponse.json({ error: e.message }, { status: 422 })
    if (isOutOfCredit(e)) {
      await noteOutOfCredit('Vendor web search')
      return NextResponse.json({ error: CREDIT_USER_MESSAGE }, { status: 503 })
    }
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: 'The web search is busy right now. Try again in a minute.' }, { status: 429 })
    if (e instanceof Anthropic.APIError) return NextResponse.json({ error: `The web search could not finish (${e.status ?? 'error'}). Try again.` }, { status: 502 })
    return NextResponse.json({ error: 'The web search could not finish. Try again.' }, { status: 500 })
  }
}

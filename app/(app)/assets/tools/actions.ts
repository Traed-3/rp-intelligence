'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canAssignTools } from '@/lib/truck-tools'

/** The office places a tool that came off a receipt with no truck named, moves one to another truck, or sets one aside. */
async function office() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile?.company_id || !canAssignTools(profile.role)) return null
  return { admin, profile }
}

async function companyAsset(admin: ReturnType<typeof createAdminClient>, companyId: string, assetId: unknown) {
  if (typeof assetId !== 'string' || !/^[0-9a-f-]{36}$/i.test(assetId)) return null
  const { data } = await admin.from('assets').select('id').eq('id', assetId).eq('company_id', companyId).maybeSingle()
  return data?.id ?? null
}

function refresh(...assetIds: (string | null | undefined)[]) {
  revalidatePath('/assets/tools')
  for (const id of new Set(assetIds.filter(Boolean))) {
    revalidatePath(`/assets/${id}/tools`)
    revalidatePath(`/assets/${id}`)
  }
}

/** Put a tool on a truck (from "Needs a truck"), or move it from one truck to another. */
export async function assignToolItem(itemId: string, formData: FormData) {
  const ctx = await office()
  if (!ctx) return
  const { admin, profile } = ctx
  const assetId = await companyAsset(admin, profile.company_id, formData.get('asset_id'))
  if (!assetId) return
  const { data: item } = await admin.from('asset_tool_items').select('id, asset_id')
    .eq('id', itemId).eq('company_id', profile.company_id).maybeSingle()
  if (!item) return
  await admin.from('asset_tool_items').update({
    asset_id: assetId, truck_source: 'office', suggested_asset_id: null, status: 'on_truck', updated_at: new Date().toISOString(),
  }).eq('id', item.id)
  refresh(item.asset_id, assetId)
}

/** Every waiting tool that has a suggested truck goes on that truck. */
export async function acceptSuggestedTrucks() {
  const ctx = await office()
  if (!ctx) return
  const { admin, profile } = ctx
  const { data: rows } = await admin.from('asset_tool_items').select('id, suggested_asset_id')
    .eq('company_id', profile.company_id).is('asset_id', null).eq('status', 'on_truck').not('suggested_asset_id', 'is', null)
  const now = new Date().toISOString()
  const placed: string[] = []
  for (const r of rows ?? []) {
    const { error } = await admin.from('asset_tool_items')
      .update({ asset_id: r.suggested_asset_id, truck_source: 'office', suggested_asset_id: null, updated_at: now })
      .eq('id', r.id).is('asset_id', null)
    if (!error) placed.push(r.suggested_asset_id as string)
  }
  refresh(...placed)
}

/** "Not a truck tool": a shop or job purchase, or something that is not a tool. Kept, out of every list, and can be put back. */
export async function dismissToolItem(itemId: string) {
  const ctx = await office()
  if (!ctx) return
  const { admin, profile } = ctx
  const { data: item } = await admin.from('asset_tool_items').select('id, asset_id, source_document_id')
    .eq('id', itemId).eq('company_id', profile.company_id).maybeSingle()
  if (!item?.source_document_id) return   // hand-logged tools are changed on the truck's own page
  await admin.from('asset_tool_items').update({
    asset_id: null, suggested_asset_id: null, status: 'removed', truck_source: 'not_truck', updated_at: new Date().toISOString(),
  }).eq('id', item.id)
  refresh(item.asset_id)
}

/** Undo "Not a truck tool": back to "Needs a truck". */
export async function restoreToolItem(itemId: string) {
  const ctx = await office()
  if (!ctx) return
  const { admin, profile } = ctx
  await admin.from('asset_tool_items').update({ status: 'on_truck', truck_source: null, updated_at: new Date().toISOString() })
    .eq('id', itemId).eq('company_id', profile.company_id).eq('truck_source', 'not_truck')
  refresh()
}

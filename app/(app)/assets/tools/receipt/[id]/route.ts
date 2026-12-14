import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { safeReceiptUrl } from '@/lib/receipt-url'
import { INBOX_BUCKET } from '@/lib/billing-inbox-sync'

export const runtime = 'nodejs'

/**
 * The receipt a truck tool was bought on. Its expense's receipt link when there is one, else the emailed receipt itself
 * (private `billing-inbox` bucket, 10-minute signed link). Only for the tool's own company.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('company_id').eq('id', user.id).single()
  if (!profile?.company_id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { data: item } = await admin.from('asset_tool_items').select('receipt_url, source_document_id')
    .eq('id', id).eq('company_id', profile.company_id).maybeSingle()
  if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const direct = safeReceiptUrl(item.receipt_url)
  if (direct) return NextResponse.redirect(direct)
  if (item.source_document_id) {
    const { data: doc } = await admin.from('billing_inbox_documents').select('primary_path')
      .eq('id', item.source_document_id).eq('company_id', profile.company_id).maybeSingle()
    if (doc?.primary_path) {
      const { data: signed } = await admin.storage.from(INBOX_BUCKET).createSignedUrl(doc.primary_path, 600)
      if (signed?.signedUrl) return NextResponse.redirect(signed.signedUrl)
    }
  }
  return NextResponse.json({ error: 'No receipt file on record for this tool' }, { status: 404 })
}

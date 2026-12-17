import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { roleMayVisit } from '@/lib/role-access'
import { CSI_PATH, CSI_PHOTO_BUCKET, type CsiPhoto } from '@/lib/customer-supplied'

/** GET /inventory/customer-supplied/[id]/photo/[photoId] — a 10-minute signed link to one photo (same people as the list). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string; photoId: string }> }) {
  const { id, photoId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('company_id, role').eq('id', user.id).single()
  if (!profile?.company_id || !roleMayVisit(profile.role, CSI_PATH)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { data: row } = await admin.from('customer_supplied_items').select('photos').eq('id', id).eq('company_id', profile.company_id).maybeSingle()
  const photo = ((row?.photos as CsiPhoto[] | null) ?? []).find(p => p.id === photoId)
  if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { data, error } = await admin.storage.from(CSI_PHOTO_BUCKET).createSignedUrl(photo.path, 60 * 10)
  if (error || !data) return NextResponse.json({ error: 'Could not sign URL' }, { status: 500 })
  return NextResponse.redirect(data.signedUrl)
}

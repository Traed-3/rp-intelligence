import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canReadConstruction } from '@/lib/construction'

/**
 * Opens one site file (as-built, close-out, photo) from the private construction-docs bucket: a 10-minute signed link.
 * Same access as the site page (Construction readers, no Construction block). `?thumb=1` = the small picture.
 */
export async function GET(req: Request, { params }: { params: Promise<{ site: string; id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!profile || !canReadConstruction(profile)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { data: block } = await admin.from('profile_module_blocks').select('module').eq('profile_id', user.id).eq('module', 'construction').maybeSingle()
  if (block) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data: f } = await admin.from('con_site_files').select('file_path, thumb_path, file_name').eq('id', id).eq('company_id', profile.company_id).maybeSingle()
  if (!f) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const url = new URL(req.url)
  const path = url.searchParams.get('thumb') === '1' && f.thumb_path ? f.thumb_path : f.file_path
  const download = url.searchParams.get('download') === '1' ? f.file_name : undefined
  const { data, error } = await admin.storage.from('construction-docs').createSignedUrl(path, 60 * 10, download ? { download } : undefined)
  if (error || !data?.signedUrl) return NextResponse.json({ error: 'The file could not be opened' }, { status: 502 })
  return NextResponse.redirect(data.signedUrl, 302)
}

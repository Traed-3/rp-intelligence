import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasComplianceGrant } from '@/lib/compliance-guard'
import { isSurveyOnly } from '@/lib/field-surveys'
import { canFileDqf } from '@/lib/assistant/access'
import { prepareAttachment, removeAttachments } from '@/lib/assistant/attachments-server'

// RP Assist attachments (lib/assistant/attachments.ts explains the whole trip).
//   POST   { name, type, size } -> a one-time upload ticket; the browser then sends the file straight to storage.
//   DELETE { ids }              -> delete the person's own waiting files (remove button, New chat).
// Only someone who may file into DQF & Certs gets a ticket; anyone may delete their own waiting files.

async function who() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id, company_id, role, is_active').eq('id', user.id).single()
  if (!profile?.company_id || profile.is_active === false || isSurveyOnly(profile.role)) return null
  return { admin, profile: profile as { id: string; company_id: string; role: string | null } }
}

export async function POST(request: NextRequest) {
  const me = await who()
  if (!me) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 })
  const { admin, profile } = me
  const [{ data: blocks }, complianceGranted] = await Promise.all([
    admin.from('profile_module_blocks').select('module').eq('profile_id', profile.id),
    hasComplianceGrant(admin, profile.company_id, profile.id),
  ])
  const allowed = canFileDqf({ userId: profile.id, role: profile.role ?? 'viewer', blockedModules: (blocks ?? []).map(b => b.module), complianceGranted })
  if (!allowed) return NextResponse.json({ error: 'Attaching documents to RP Assist is only for people who can file into DQF & Certs.' }, { status: 403 })
  const body = await request.json().catch(() => ({}))
  const res = await prepareAttachment(admin, profile.company_id, profile.id, { name: body.name, type: body.type, size: body.size })
  if ('error' in res) return NextResponse.json({ error: res.error }, { status: 400 })
  return NextResponse.json(res)
}

export async function DELETE(request: NextRequest) {
  const me = await who()
  if (!me) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const removed = await removeAttachments(me.admin, me.profile.company_id, me.profile.id, body.ids)
  return NextResponse.json({ ok: true, removed })
}

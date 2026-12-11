import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { type TrainingRecord, trainingVideosFor, isTrainingOffice } from '@/lib/training'
import { isCertificateReady, certificateFileName } from '@/lib/training-certificate'
import { certInput } from '@/lib/training-certificate-send'
import { renderTrainingCertificate } from '@/lib/training-certificate-pdf'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * GET /training/<slug>/certificate — the signed-in person's certificate for that course, drawn from their record.
 * The office (TRAINING_OFFICE_ROLES) may add ?person=<profile id> for anyone in the company. ?download=1 saves it.
 * Only a completed course has one.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  const { data: me } = await admin.from('profiles').select('id, company_id, role').eq('id', user.id).single()
  if (!me) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const video = trainingVideosFor(me.role).find(v => v.slug === slug)
  if (!video) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const person = request.nextUrl.searchParams.get('person') || me.id
  if (person !== me.id && !isTrainingOffice(me.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { data } = await admin.from('training_records').select('*').eq('company_id', me.company_id).eq('profile_id', person).eq('slug', slug).eq('version', video.version).maybeSingle()
  const r = data as TrainingRecord | null
  if (!r || !isCertificateReady(r, video)) return NextResponse.json({ error: 'This training is not complete yet, so there is no certificate.' }, { status: 404 })
  const pdf = await renderTrainingCertificate(certInput(r, video))
  const disposition = request.nextUrl.searchParams.get('download') ? 'attachment' : 'inline'
  return new NextResponse(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `${disposition}; filename="${certificateFileName(r, video).replace(/"/g, '')}"`, 'Cache-Control': 'no-store' } })
}

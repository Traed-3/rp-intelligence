import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPendingCertificates } from '@/lib/training-certificate-send'

// Training certificate catch-up (lib/training-certificate-send.ts): emails the certificate of any training completed in
// the last 14 days whose email did not go when it was finished (Resend down, server stopped). Supabase pg_cron calls it
// every hour (migration training_certificates_cron.sql) with the Vault token `rps_sync_token`; CRON_SECRET also works.
// Returns counts only.
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

export async function GET(req: NextRequest) {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '') || null
  let ok = !!process.env.CRON_SECRET && bearer === process.env.CRON_SECRET
  if (!ok && bearer) {
    const { data, error } = await createAdminClient().rpc('sync_token_ok', { t: bearer })
    ok = !error && data === true
  }
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json(await sendPendingCertificates(createAdminClient()), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('training certificates:', e instanceof Error ? e.message.slice(0, 300) : 'error')
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
}

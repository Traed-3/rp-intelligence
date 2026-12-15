import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { runComplianceCheck } from '@/lib/compliance-notices'
import { sweepStaleAttachments } from '@/lib/assistant/attachments-server'

export const maxDuration = 120

/**
 * GET /api/compliance/check — the daily DQF & certification expiry check.
 * Fired by Supabase pg_cron at 7am ET (and again at noon ET as a retry; every send is deduped in hr_notice_log, so a
 * second run the same day only sends what the first one failed to) — migration compliance_check_cron.sql, Vault token
 * `rps_sync_token`. CRON_SECRET (Bearer or ?secret=) still works for a manual run (.github/workflows/compliance-check.yml).
 * Sends nothing while Compliance → Settings "Send emails" is off; `dry_run=1` previews regardless.
 * Also deletes RP Assist attachments left unfiled for over a day (lib/assistant/attachments-server.ts).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  const q = request.nextUrl.searchParams
  const bearer = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '') || null
  const admin = createAdminClient()
  let ok = !!secret && (bearer === secret || q.get('secret') === secret)
  if (!ok && bearer) {
    const { data, error } = await admin.rpc('sync_token_ok', { t: bearer })
    ok = !error && data === true
  }
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: companies } = await admin.from('companies').select('id, name')
  const results = []
  for (const c of companies ?? []) {
    results.push({ company: c.name, ...(await runComplianceCheck(admin, c.id, { dryRun: q.get('dry_run') === '1' })) })
  }
  // Documents attached in RP Assist that were never filed into DQF & Certs: deleted after a day (personal records).
  const assistFilesRemoved = q.get('dry_run') === '1' ? 0 : await sweepStaleAttachments(admin).catch(() => 0)
  return NextResponse.json({ ok: true, results, assistFilesRemoved })
}

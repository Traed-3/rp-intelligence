import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { runComplianceCheck } from '@/lib/compliance-notices'
import { sweepStaleAttachments } from '@/lib/assistant/attachments-server'

export const maxDuration = 120

/**
 * GET /api/compliance/check — the daily DQF & certification expiry check.
 * Fired every morning by .github/workflows/compliance-check.yml (CRON_SECRET, Bearer or ?secret=).
 * Sends nothing while Compliance → Settings "Send emails" is off; `dry_run=1` previews regardless.
 * Also deletes RP Assist attachments left unfiled for over a day (lib/assistant/attachments-server.ts).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization')
  const q = request.nextUrl.searchParams
  if (!secret || (auth !== `Bearer ${secret}` && q.get('secret') !== secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const admin = createAdminClient()
  const { data: companies } = await admin.from('companies').select('id, name')
  const results = []
  for (const c of companies ?? []) {
    results.push({ company: c.name, ...(await runComplianceCheck(admin, c.id, { dryRun: q.get('dry_run') === '1' })) })
  }
  // Documents attached in RP Assist that were never filed into DQF & Certs: deleted after a day (personal records).
  const assistFilesRemoved = q.get('dry_run') === '1' ? 0 : await sweepStaleAttachments(admin).catch(() => 0)
  return NextResponse.json({ ok: true, results, assistFilesRemoved })
}

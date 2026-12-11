'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { BOX_COLS, type Mailbox } from '@/lib/rpmail/access'
import { syncMailbox } from '@/lib/rpmail/sync'
import { canSeeClockBoard } from '@/lib/time-clock'

// "Sync now" on the On the Clock board (Trae, 12/11/26: "can I get a manual force for clock in sync?").
// 1) bring the const.log.rp mailbox up to date in RPMail's index (the 5-minute sync can be up to 5 minutes behind),
// 2) leave a row in clock_sync_requests. The Mac Studio (~/rps-timeclock/sync_watch.py, every 15 s) runs the same
//    truck-log clock-in pass the schedule runs and writes back what it did; the button asks for that answer.
const TRUCK_LOG = 'const.log.rp@gmail.com'
const REUSE_SECONDS = 120

export type ClockSyncState = { id: string; picked: boolean; finished: boolean; ok: boolean | null; summary: string | null; mail: string | null }

async function boardUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await createAdminClient().from('profiles').select('id, company_id, role').eq('id', user.id).single()
  return data && canSeeClockBoard(data.role) ? data : null
}

export async function requestClockSync(): Promise<{ id: string; mail: string | null } | { error: string }> {
  const me = await boardUser()
  if (!me) return { error: 'You do not have the On the Clock board.' }
  const admin = createAdminClient()

  // Someone pressed it a moment ago and the Mac Studio has not finished: follow that one instead of starting another.
  const since = new Date(Date.now() - REUSE_SECONDS * 1000).toISOString()
  const { data: open } = await admin.from('clock_sync_requests').select('id').eq('company_id', me.company_id)
    .is('finished_at', null).gte('requested_at', since).order('requested_at', { ascending: false }).limit(1).maybeSingle()
  if (open) return { id: open.id, mail: null }

  let mail: string | null = null
  try {
    const { data: box } = await admin.from('rpmail_mailboxes').select(BOX_COLS).eq('company_id', me.company_id).eq('address', TRUCK_LOG).maybeSingle()
    if (!box) mail = 'The truck-log mailbox is not connected in RPMail, so this uses the mail already synced.'
    else {
      const r = await syncMailbox(box as Mailbox, 12_000)
      if (r.busy) mail = 'The truck-log mailbox was already syncing; this uses what it had.'
    }
  } catch {
    mail = 'Could not reach the truck-log mailbox just now; this uses the mail already synced.'
  }

  const { data, error } = await admin.from('clock_sync_requests').insert({ company_id: me.company_id, requested_by: me.id }).select('id').single()
  if (error || !data) return { error: 'Could not start the sync. Try again in a minute.' }
  return { id: data.id, mail }
}

export async function clockSyncStatus(id: string): Promise<ClockSyncState | null> {
  const me = await boardUser()
  if (!me || !/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data } = await createAdminClient().from('clock_sync_requests').select('id, picked_at, finished_at, ok, summary')
    .eq('id', id).eq('company_id', me.company_id).maybeSingle()
  if (!data) return null
  return { id: data.id, picked: !!data.picked_at, finished: !!data.finished_at, ok: data.ok, summary: data.summary, mail: null }
}

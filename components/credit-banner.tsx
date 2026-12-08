import { canUseSettings } from '@/lib/role-access'
import { getCreditOutage, outageWhen } from '@/lib/anthropic-credit'

/**
 * Red strip at the top of every page for the office logins (Settings roles) while the company's Claude credit is out
 * (lib/anthropic-credit.ts). Reads one small row; draws nothing when there is no outage or the read fails.
 */
export async function CreditBanner({ role }: { role: string | null }) {
  if (!canUseSettings(role)) return null
  const outage = await getCreditOutage().catch(() => null)
  if (!outage) return null
  return (
    <div role="alert" className="print:hidden border-b border-danger/30 bg-danger-soft px-4 py-2.5 text-sm text-danger">
      <strong className="font-semibold">Claude credit ran out {outageWhen(outage.out_since)}.</strong>{' '}
      Ticket and receipt reading, RP Assist and photo reading are paused. Nothing is lost: the reads wait in line and start
      again by themselves once an owner adds credit at platform.claude.com → Billing.
    </div>
  )
}

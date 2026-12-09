import { redirect } from 'next/navigation'

// The phone's Daily Update is the Forms one now (Trae, 12/9/26): same update on the job, plus the email to the
// Construction Department at the end. Old links and the phone home tile land there.
export default function MobileDailyUpdatePage() {
  redirect('/forms/daily-update')
}

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import AppNav from '@/components/app-nav'
import { NotificationBell } from '@/components/notifications/notification-bell'
import { AskRps } from '@/components/assistant/ask-rps'
import { assistantSuggestions } from '@/lib/assistant/suggestions'
import { canFileDqf } from '@/lib/assistant/access'
import { hasComplianceGrant } from '@/lib/compliance-guard'
import { isSurveyOnly, DEFAULT_NEW_USER_ROLE } from '@/lib/field-surveys'
import { hasRpmail } from '@/lib/rpmail/has'
import { loadUiPrefs, textSizeCss, textSizeOf } from '@/lib/ui-prefs'
import { CreditBanner } from '@/components/credit-banner'
import { FileViewerHost } from '@/components/file-viewer'
import { buildNav } from '@/lib/nav-items'
import { shortcutTargets, shortcutsFor } from '@/lib/shortcuts'
import { ShortcutBar } from '@/components/shortcuts/shortcut-tiles'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()

  // Only people added in Settings → Users have a profile; proxy.ts signs anyone else out before this runs.
  const { data: profile } = await admin
    .from('profiles')
    .select('id, company_id, role')
    .eq('id', user.id)
    .single()
  if (!profile) redirect('/login?denied=1')

  // Notifications — skip if we still have no profile (should never happen)
  const surveyOnly = isSurveyOnly(profile?.role)   // Field Survey Only login: no bell, no RP Assist, slim nav
  let filteredNotifications: any[] = []
  if (profile?.company_id && !surveyOnly) {
    const { data } = await admin
      .from('notifications')
      .select('id, type, title, message, link, is_read, created_at')
      .eq('company_id', profile.company_id)
      .or(`recipient_id.is.null,recipient_id.eq.${profile.id}`)
      .order('created_at', { ascending: false })
      .limit(15)
    filteredNotifications = data ?? []
  }

  const unreadCount = filteredNotifications.filter(n => !n.is_read).length

  const { data: blocks } = await admin.from('profile_module_blocks').select('module').eq('profile_id', user.id)
  const blockedModules = (blocks ?? []).map(b => b.module)
  const complianceGranted = await hasComplianceGrant(admin, profile?.company_id, user.id)
  const rpmail = await hasRpmail(admin, user.id)   // RPMail is per user: turned on by the person, or their own linked one
  // The built-in RPMail turned on (not just a link to their own): RP Assist can then check mail and write replies.
  const { data: mailOn } = await admin.from('rpmail_users').select('enabled').eq('profile_id', user.id).maybeSingle()
  const prefs = await loadUiPrefs(admin, user.id)   // the person's own menu order / hidden entries / phone tabs

  const textCss = textSizeCss(textSizeOf(prefs))   // the person's phone text size (set on the phone home screen)
  // The Menu bar: the pages the person right-clicked in the menu and put there (lib/shortcuts.ts). Only pages in their own menu.
  const barShortcuts = surveyOnly || !prefs.shortcuts?.bar?.length ? [] : shortcutsFor(prefs.shortcuts, 'bar',
    shortcutTargets(buildNav({ role: profile?.role ?? DEFAULT_NEW_USER_ROLE, userId: user.id, blockedModules, complianceGranted, hasRpmail: !!rpmail }).sidebar))

  return (
    <div className="flex min-h-screen bg-surface">
      {textCss && <style>{textCss}</style>}
      <AppNav email={user.email ?? ''} role={profile?.role ?? DEFAULT_NEW_USER_ROLE} userId={user.id} blockedModules={blockedModules} complianceGranted={complianceGranted} prefs={prefs} hasRpmail={!!rpmail} />

      {/* Notification bell — top right on desktop */}
      {!surveyOnly && <div className="fixed top-3.5 right-4 z-20 hidden md:block print:hidden">
        <NotificationBell
          initialNotifications={(filteredNotifications ?? []) as any[]}
          unreadCount={unreadCount}
        />
      </div>}

      <main className="rp-main flex-1 min-w-0 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0 overflow-y-auto overflow-x-hidden">
        <CreditBanner role={profile?.role ?? null} />
        <ShortcutBar items={barShortcuts} />
        {children}
      </main>

      {/* Every receipt, PDF and photo opens over the page with a Back button (components/file-viewer.tsx). */}
      <FileViewerHost />

      {/* In-app AI assistant */}
      {!surveyOnly && <AskRps userId={user.id} mail={!!mailOn?.enabled}
        // Attach a document for RP Assist to file into DQF & Certs: same rule the server checks (canFileDqf).
        attach={canFileDqf({ userId: user.id, role: profile?.role ?? DEFAULT_NEW_USER_ROLE, blockedModules, complianceGranted })}
        suggestions={assistantSuggestions({ userId: user.id, role: profile?.role ?? DEFAULT_NEW_USER_ROLE, blockedModules, complianceGranted, mail: !!mailOn?.enabled })} />}
    </div>
  )
}

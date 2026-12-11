'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { useAutoFold } from '@/components/use-auto-fold'
import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { ColorPicker } from '@/components/ui/color-picker'
import { buildNav, byNavGroup, flatNav, navGroup, type NavItem } from '@/lib/nav-items'
import { visible, MAX_TABS, type UiPrefs } from '@/lib/ui-prefs'
import { openMailWindow } from '@/lib/rpmail/window'

export default function AppNav({ email, role, userId, blockedModules, complianceGranted, prefs, hasRpmail }: { email: string; role?: string; userId?: string; blockedModules?: string[]; complianceGranted?: boolean; prefs?: UiPrefs; hasRpmail?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const { sidebar, defaultTabs, tabChoices, surveyOnly } = buildNav({ role, userId, blockedModules, complianceGranted, hasRpmail })

  // The person's own order and hidden entries (Settings → Personalize). Settings itself can never be hidden.
  // Then kept in its three groups (Dashboard / RPMail / My Plate, then Maintenance / Service Dispatch / Construction, then the rest).
  const visibleNavItems = surveyOnly ? sidebar : byNavGroup(visible(sidebar, prefs?.nav, ['/settings']))

  // Phone bottom bar: the tabs they picked, or the standard set.
  const picked = (prefs?.tabs ?? []).map(href => tabChoices.find(t => t.href === href)).filter((t): t is NavItem => !!t).slice(0, MAX_TABS)
  const mobileItems = surveyOnly || picked.length === 0 ? defaultTabs : picked
  // Everything else lives behind "More": the rest of the sidebar, plus any standard tab they took off the bar.
  const flatItems = flatNav(visibleNavItems)
  const moreItems = surveyOnly ? [] : [
    ...flatItems,
    ...(picked.length ? defaultTabs.filter(t => !flatItems.some(v => v.href === t.href)) : []),
  ].filter(i => !mobileItems.some(m => m.href === i.href))
  const [moreOpen, setMoreOpen] = useState(false)
  const moreActive = moreItems.some(i => (i.match ?? [i.href]).some(m => pathname === m || pathname.startsWith(m + '/')))

  const on = (i: NavItem) => (i.match ?? [i.href]).some(m => pathname === m || pathname.startsWith(m + '/'))
  // A page with its own menu entry (Site Lookup, under /construction) lights up alone, not together with its parent.
  const lit = (i: NavItem) => on(i) && !flatItems.some(o => o !== i && o.href.startsWith(i.href + '/') && on(o))
  // Drop-down lists (Trae, 11/30/26). Construction shows its list while you are in Construction or on one of its pages.
  // HR-Employee is a heading: pressing it opens or closes its list, and it starts open when you are on one of its pages.
  // The arrow on any entry opens or closes its list without leaving the page (Trae, 12/1/26); what the arrow last did wins.
  const [openLists, setOpenLists] = useState<Record<string, boolean>>({})
  // Expenses and All Tickets are listed under every department (Trae, 12/11/26). Only the department they were opened
  // from keeps its list open and lights the entry; the main-list entry stays dark meanwhile. Any other menu press clears it.
  const [copyFrom, setCopyFrom] = useState<string>()
  const kidLit = (parent: NavItem, k: NavItem) => (!k.copy || parent.key === copyFrom) && lit(k)
  const copyPaths = new Set(visibleNavItems.flatMap(p => (p.children ?? []).filter(k => k.copy && kidLit(p, k)).map(k => k.href.split('?')[0])))
  const kidOn = (i: NavItem) => (i.children ?? []).some(k => kidLit(i, k))
  const isOpen = (i: NavItem) => !!i.children?.length && (openLists[i.key] ?? (i.toggle ? kidOn(i) : on(i) || kidOn(i)))
  // An opened list folds back up by itself when the person chose a time on Settings -> Personalize (Trae, 12/9/26: "when
  // you open Construction I want a way to automatically close the menu back up"); never while the pointer is on the menu.
  // Pressing the entry, its arrow or one of its pages starts its time again. Never (the standard) = as it always was.
  const { touch, hover } = useAutoFold(prefs?.navFold ?? 0, visibleNavItems.filter(isOpen).map(i => i.key), key => setOpenLists(o => ({ ...o, [key]: false })))
  const rowClass = (active: boolean, within = false) => cn(
    'group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-left text-sm transition-colors',
    active ? 'bg-sidebar-accent text-foreground'
      : cn(within ? 'text-foreground' : 'text-gray-600', 'hover:bg-sidebar-accent hover:text-foreground focus-visible:bg-sidebar-accent focus-visible:text-foreground active:bg-sidebar-accent')
  )
  const iconClass = (i: NavItem, active: boolean, within = false) => cn('size-[18px] shrink-0 transition-colors',
    active ? (i.gold ? 'text-gold' : 'text-brand') : within ? 'text-gold' : 'text-gray-400 group-hover:text-gold group-focus-visible:text-gold')

  async function handleSignOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  const tabClass = (on: boolean) => cn(
    'relative flex min-w-0 flex-auto flex-col items-center gap-1 px-1 pt-2 pb-1.5 text-xs font-medium transition-colors active:bg-sidebar-accent',
    on ? 'text-foreground' : 'text-gray-600'
  )
  // The label sits in its own span so it can be a touch smaller than the bold-link rule's size and never collide with its neighbours.
  const tabLabel = 'block max-w-full truncate text-[10.5px] leading-none tracking-tight'
  const tabMark = (on: boolean) => on && <span aria-hidden className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-brand" />

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="dark rp-sidebar hidden md:flex print:hidden sticky top-0 h-screen w-60 shrink-0 flex-col border-r border-sidebar-border text-foreground" {...hover}>
        {/* Brand */}
        <div className="px-4 pt-4 pb-3">
          <Link href="/dashboard" aria-label="RP Intelligence home" className="rp-flat inline-block rounded-lg bg-white px-1.5 py-1 dark:ring-1 dark:ring-white/10">
            <Image
              src="/logo-full-v4.png"
              alt="RP Intelligence"
              width={220}
              height={100}
              priority
              className="h-14 w-auto"
            />
          </Link>
        </div>

        {/* Nav links */}
        <nav aria-label="Main" className="flex-1 space-y-px overflow-y-auto px-3 py-2">
          {visibleNavItems.map((item, idx) => {
            const isActive = !item.toggle && lit(item) && !copyPaths.has(item.href)
            // A short amber line where one group ends and the next begins (Trae, 11/28/26).
            const newGroup = !surveyOnly && idx > 0 && navGroup(item) !== navGroup(visibleNavItems[idx - 1])
            const kids = item.children ?? []
            const open = isOpen(item)
            const within = !isActive && kidOn(item)   // one of its pages is the open page
            const arrowClass = cn('size-4 shrink-0 text-gray-400 transition-transform', open && 'rotate-180')
            const setOpen = (to: boolean) => { touch(item.key); setOpenLists(o => ({ ...o, [item.key]: to })) }
            const pressed = () => { setCopyFrom(undefined); if (kids.length) setOpen(true) }
            return (
              <div key={item.key}>
              {newGroup && <div aria-hidden className="mx-2.5 my-2 h-px bg-amber-brand/70" />}
              {item.toggle ? (
                <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
                  // Links in the menu are bold and a step larger (the navigation-link rule in globals.css); a heading is a button, so it is given the same here.
                  className={cn(rowClass(false, within), 'text-base font-bold')}>
                  <item.icon className={iconClass(item, false, within)} strokeWidth={1.9} />
                  <span className="truncate">{item.label}</span>
                  <ChevronDown aria-hidden className={cn('ml-auto', arrowClass)} />
                </button>
              ) : (
              <div className="relative">
              <Link
                href={item.href}
                // RPMail opens in a window of its own (Trae, 11/25/26), so it stays loaded while the rest of the app is used.
                // A second press brings that window back without reloading it. Ctrl / Cmd / middle click still opens a tab.
                // Pressing an entry that has a list opens the list, even after its arrow closed it.
                onClick={item.href === '/rpmail' ? e => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && openMailWindow()) e.preventDefault() } : pressed}
                title={item.href === '/rpmail' ? 'Opens in its own window' : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={cn(rowClass(isActive, within), kids.length > 0 && 'pr-9')}
              >
                {isActive && <span aria-hidden className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-brand" />}
                {/* Pointing at an entry (or tabbing to it) lights the row and turns its icon gold, so you can see what you are about
                    to open (Trae, 11/24/26). Forms is gold only while it is the open page; the others turn blue. */}
                <item.icon className={iconClass(item, isActive, within)} strokeWidth={isActive ? 2.2 : 1.9} />
                <span className="truncate">{item.label}</span>
              </Link>
              {/* The arrow is its own button beside the link: it only opens or closes the list, it never changes the page. */}
              {kids.length > 0 && (
                <button type="button" aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'} the ${item.label} list`} onClick={() => setOpen(!open)}
                  className="absolute right-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md transition-colors hover:bg-white/10 focus-visible:bg-white/10">
                  <ChevronDown aria-hidden className={arrowClass} />
                </button>
              )}
              </div>
              )}
              {/* The pages under an entry: indented on a thin line, the way RPMail lists its mailboxes. */}
              {open && (
                <div className="mb-1 ml-[19px] mt-px space-y-px border-l border-white/15 pl-2">
                  {kids.map(kid => {
                    const kidActive = kidLit(item, kid)
                    return (
                      <Link key={kid.key} href={kid.href} aria-current={kidActive ? 'page' : undefined} onClick={() => { touch(item.key); setCopyFrom(kid.copy ? item.key : undefined) }}
                        className={cn('group relative flex items-center gap-2 rounded-md px-2 py-[5px] text-[13px] transition-colors',
                          kidActive ? 'bg-sidebar-accent text-foreground' : 'text-gray-600 hover:bg-sidebar-accent hover:text-foreground focus-visible:bg-sidebar-accent focus-visible:text-foreground')}>
                        {kidActive && <span aria-hidden className="absolute -left-[9px] top-1 bottom-1 w-[2px] rounded-full bg-amber-brand" />}
                        <kid.icon className={cn('size-4 shrink-0 transition-colors', kidActive ? 'text-gold' : 'text-gray-400 group-hover:text-gold group-focus-visible:text-gold')} strokeWidth={1.9} />
                        <span className="truncate">{kid.label}</span>
                      </Link>
                    )
                  })}
                </div>
              )}
              </div>
            )
          })}
        </nav>

        {/* Appearance, user, sign out */}
        <div className="space-y-2 border-t border-sidebar-border px-3 py-3">
          <ThemeToggle className="w-full" />
          <ColorPicker className="w-full" />
          <p className="truncate px-2.5 text-xs text-gray-500" title={email}>{email}</p>
          <button
            onClick={handleSignOut}
            className="group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-sm font-medium text-gray-600 transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:bg-sidebar-accent"
          >
            <LogOut className="size-[18px] shrink-0 text-gray-400 transition-colors group-hover:text-gold group-focus-visible:text-gold" strokeWidth={1.9} />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile bottom nav: the desktop side menu laid along the bottom, so it is the same navy with the same gold icons. */}
      <nav aria-label="Main" className="dark rp-sidebar md:hidden print:hidden fixed bottom-0 left-0 right-0 z-50 flex border-t border-sidebar-border pb-[env(safe-area-inset-bottom)] text-foreground shadow-[0_-4px_16px_oklch(0_0_0/0.18)]">
        {mobileItems.map((item) => {
          const isActive = pathname === item.href || (item.href !== '/mobile' && pathname.startsWith(item.href + '/'))
          return (
            <Link key={item.href} href={item.href} aria-current={isActive ? 'page' : undefined} className={tabClass(isActive)}>
              {tabMark(isActive)}
              <item.icon className={cn('size-[22px]', isActive ? 'text-gold' : 'text-gray-400')} strokeWidth={isActive ? 2.2 : 1.8} />
              <span className={tabLabel}>{item.label}</span>
            </Link>
          )
        })}
        {moreItems.length > 0 && (
          <button
            type="button"
            onClick={() => setMoreOpen(o => !o)}
            className={tabClass(moreOpen || moreActive)}
            aria-expanded={moreOpen}
          >
            {tabMark(moreOpen || moreActive)}
            {moreOpen ? <X className="size-[22px] text-gold" /> : <Menu className={cn('size-[22px]', moreActive ? 'text-gold' : 'text-gray-400')} strokeWidth={1.8} />}
            <span className={cn(tabLabel, 'font-bold')}>More</span>
          </button>
        )}
      </nav>

      {/* Mobile "More" sheet */}
      {moreOpen && (
        <div className="md:hidden print:hidden fixed inset-0 z-40" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-black/40 rp-sent-in" />
          <div className="dark rp-sidebar absolute bottom-[calc(3.5rem+env(safe-area-inset-bottom))] left-0 right-0 max-h-[70vh] overflow-y-auto rounded-t-2xl border-t-[3px] border-amber-brand p-3 pb-4 text-foreground shadow-xl" onClick={e => e.stopPropagation()}>
            <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/25" />
            <div className="grid grid-cols-3 gap-2">
              {moreItems.map(item => (
                <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)}
                  aria-current={on(item) ? 'page' : undefined}
                  className={cn('rp-flat flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center text-xs font-medium active:bg-sidebar-accent',
                    on(item) ? 'border-amber-brand/60 bg-sidebar-accent text-foreground' : 'border-sidebar-border bg-white/5 text-gray-700')}>
                  <item.icon className="size-6 text-gold" />
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <ThemeToggle className="w-32 shrink-0" />
              <ColorPicker className="shrink-0 py-2 text-gray-700" />
              <button onClick={handleSignOut} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-sidebar-border py-2 text-sm font-medium text-gray-700 active:bg-sidebar-accent">
                <LogOut className="size-4 text-gray-400" />Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

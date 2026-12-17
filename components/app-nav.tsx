'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { Fragment, useEffect, useRef, useState, useTransition } from 'react'
import { useAutoFold } from '@/components/use-auto-fold'
import { Check, ChevronDown, Eye, EyeOff, LogOut, Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { ColorPicker } from '@/components/ui/color-picker'
import { buildNav, flatNav, type NavItem } from '@/lib/nav-items'
import { MAX_TABS, type UiPrefs } from '@/lib/ui-prefs'
import { openMailWindow } from '@/lib/rpmail/window'
import { SHORTCUT_PLACES, shortcutTargets, shortcutsFor, type ShortcutPlace } from '@/lib/shortcuts'
import { saveNavLayout, saveShortcut } from '@/app/(app)/settings/personalize/actions'
import { arrangeNav, dropNav, isPin, NAV_SECTIONS, pinnedEntries, sectionOf, type NavLayout, type NavSection } from '@/lib/nav-layout'

export default function AppNav({ email, role, userId, blockedModules, complianceGranted, prefs, hasRpmail }: { email: string; role?: string; userId?: string; blockedModules?: string[]; complianceGranted?: boolean; prefs?: UiPrefs; hasRpmail?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const { sidebar, defaultTabs, tabChoices, surveyOnly } = buildNav({ role, userId, blockedModules, complianceGranted, hasRpmail })

  // ARRANGING THE MENU (Trae, 12/16/26: "grab each item and move it around ... hide them ... move them into any of the 3
  // sections"). Every entry can be dragged to any place in any of the three sections; right-click hides it. The pages put on
  // the Menu bar (right-click -> Create shortcut on -> Menu bar) are entries here too, in section 1 until moved.
  // Settings can be moved but never hidden. What was dropped shows at once and is saved (lib/nav-layout.ts).
  const [navOpt, setNavOpt] = useState<{ base: unknown; layout?: NavLayout; hidden: string[] } | null>(null)
  const live = navOpt && navOpt.base === prefs ? navOpt : null
  const layout = live ? live.layout : prefs?.navLayout
  const hiddenKeys = (live ? live.hidden : prefs?.nav?.hidden ?? []).filter(k => k !== '/settings')
  const hiddenSet = new Set(hiddenKeys)
  const [showHidden, setShowHidden] = useState(false)
  const pins = surveyOnly ? [] : pinnedEntries(shortcutsFor(prefs?.shortcuts, 'bar', shortcutTargets(sidebar)), sidebar)
  const allTop = surveyOnly ? sidebar : arrangeNav([...sidebar, ...pins], layout, prefs?.nav?.order)
    .map(i => (i.children?.length && !showHidden ? { ...i, children: i.children.filter(c => !hiddenSet.has(c.key)) } : i))
  const visibleNavItems = surveyOnly ? sidebar : allTop.filter(i => showHidden || !hiddenSet.has(i.key))
  const hiddenCount = surveyOnly ? 0 : [...allTop, ...allTop.flatMap(i => i.children ?? [])].filter(i => hiddenSet.has(i.key)).length
  const canArrange = !surveyOnly
  const [navNote, setNavNote] = useState<string | null>(null)
  function saveNav(nextLayout: NavLayout | undefined, nextHidden: string[]) {
    setNavOpt({ base: prefs, layout: nextLayout, hidden: nextHidden })
    saveNavLayout(nextLayout ?? null, nextHidden)
      .then(r => { if (!r.ok) setNavNote(r.message); router.refresh() })
      .catch(() => setNavNote('The menu could not be saved. Try again.'))
  }
  const setHidden = (key: string, hide: boolean) =>
    saveNav(layout, hide ? [...new Set([...hiddenKeys, key])] : hiddenKeys.filter(k => k !== key))
  // Dragging: where the entry would land (before which entry, in which section) is shown with a gold line.
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [dropAt, setDropAt] = useState<{ section: NavSection; before?: string } | null>(null)
  const bySection = (sec: NavSection) => visibleNavItems.filter(i => sectionOf(i, layout) === sec)
  type DropAt = { section: NavSection; before?: string }
  // Where an entry dropped on `item` lands: above it on its upper half, below it on its lower half.
  function spotOn(e: React.DragEvent, item: NavItem): DropAt {
    const sec = sectionOf(item, layout)
    const r = e.currentTarget.getBoundingClientRect()
    const list = bySection(sec)
    const after = e.clientY > r.top + Math.min(r.height, 34) / 2
    return { section: sec, before: after ? list[list.findIndex(i => i.key === item.key) + 1]?.key : item.key }
  }
  const showAt = (at: DropAt) => { if (dropAt?.section !== at.section || dropAt.before !== at.before) setDropAt(at) }
  function overRow(e: React.DragEvent, item: NavItem) {
    if (!dragKey) return
    e.preventDefault(); e.stopPropagation()
    e.dataTransfer.dropEffect = 'move'
    showAt(spotOn(e, item))
  }
  function overEnd(e: React.DragEvent, sec: NavSection) {
    if (!dragKey) return
    e.preventDefault(); e.stopPropagation()
    showAt({ section: sec })
  }
  // The spot is worked out again from the drop itself, so a gold line that has not caught up never misplaces it.
  function drop(e: React.DragEvent, at: DropAt | null = dropAt) {
    e.preventDefault(); e.stopPropagation()
    if (dragKey && at && at.before !== dragKey) saveNav(dropNav(allTop, layout, dragKey, at.section, at.before), hiddenKeys)
    setDragKey(null); setDropAt(null)
  }
  const endDrag = () => { setDragKey(null); setDropAt(null) }

  // Phone bottom bar: the tabs they picked, or the standard set.
  const picked = (prefs?.tabs ?? []).map(href => tabChoices.find(t => t.href === href)).filter((t): t is NavItem => !!t).slice(0, MAX_TABS)
  const mobileItems = surveyOnly || picked.length === 0 ? defaultTabs : picked
  // Everything else lives behind "More": the rest of the sidebar, plus any standard tab they took off the bar.
  const flatItems = flatNav(visibleNavItems.filter(i => !isPin(i.key) && !hiddenSet.has(i.key)))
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
  const kidOn = (i: NavItem) => (i.children ?? []).some(lit)
  const isOpen = (i: NavItem) => !!i.children?.length && (openLists[i.key] ?? (i.toggle ? kidOn(i) : on(i) || kidOn(i)))
  // An opened list folds back up by itself when the person chose a time on Settings -> Personalize (Trae, 12/9/26: "when
  // you open Construction I want a way to automatically close the menu back up"); never while the pointer is on the menu.
  // Pressing the entry, its arrow or one of its pages starts its time again. Never (the standard) = as it always was.
  const { touch, hover } = useAutoFold(prefs?.navFold ?? 0, visibleNavItems.filter(isOpen).map(i => i.key), key => setOpenLists(o => ({ ...o, [key]: false })))
  // RIGHT-CLICK -> CREATE SHORTCUT ON (Trae, 12/11/26): Menu bar, My Plate or Dashboard (lib/shortcuts.ts). A tick shows where
  // the page already is; pressing a ticked place takes it off. The menu stays open until a click elsewhere, Esc or a scroll.
  type ScMenu = { x: number; y: number; href: string; label: string; key: string; top: boolean }
  const [scMenu, setScMenu] = useState<ScMenu | null>(null)
  const [scNote, setScNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const [scPending, startSc] = useTransition()
  // What was pressed shows at once; it is dropped as soon as the page comes back with the saved choices.
  const [scOpt, setScOpt] = useState<{ base: unknown; on: Record<string, boolean> }>({ base: undefined, on: {} })
  const scOn = (place: ShortcutPlace, href: string) => {
    const k = `${place}|${href}`
    return scOpt.base === prefs?.shortcuts && k in scOpt.on ? scOpt.on[k] : (prefs?.shortcuts?.[place] ?? []).includes(href)
  }
  const scMenuRef = useRef<HTMLDivElement>(null)
  // `key` is the entry to hide; `top` = the page already is an entry of the menu itself (so Menu bar has nothing to add).
  const topHrefs = new Set(sidebar.filter(i => !i.toggle).map(i => i.href))
  const openScMenu = (href: string, label: string, key = href) => (e: React.MouseEvent) => {
    if (surveyOnly) return
    e.preventDefault()
    e.stopPropagation()
    setScNote(null)
    setScMenu({ x: Math.max(8, Math.min(e.clientX, window.innerWidth - 248)), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 290)), href, label, key, top: topHrefs.has(href) && !isPin(key) })
  }
  function toggleShortcut(place: ShortcutPlace) {
    if (!scMenu) return
    const { href } = scMenu
    const on = !scOn(place, href)
    setScOpt(o => ({ base: prefs?.shortcuts, on: { ...(o.base === prefs?.shortcuts ? o.on : {}), [`${place}|${href}`]: on } }))
    startSc(async () => {
      const r = await saveShortcut(place, href, on).catch(() => ({ ok: false, message: 'That shortcut could not be saved. Try again.' }))
      setScNote({ text: r.message, bad: !r.ok })
      if (!r.ok) setScOpt(o => { const next = { ...o.on }; delete next[`${place}|${href}`]; return { ...o, on: next } })
      router.refresh()
    })
  }
  useEffect(() => {
    if (!scMenu) return
    const away = (e: Event) => { if (!scMenuRef.current?.contains(e.target as Node)) setScMenu(null) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setScMenu(null) }
    const close = () => setScMenu(null)
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [scMenu])

  // AUTO-HIDE (Trae, 12/11/26; Settings -> Personalize): the menu stays out of sight until the pointer touches the left edge of
  // the screen, then slides in over the page and slides away again when the pointer leaves it. Tabbing into it shows it too.
  const autoHide = !surveyOnly && !!prefs?.navAutoHide
  const [peek, setPeek] = useState(false)
  const peekTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const scOpen = useRef(false)
  const overAside = useRef(false)
  const showMenu = () => { clearTimeout(peekTimer.current); setPeek(true) }
  const hideMenuSoon = () => { clearTimeout(peekTimer.current); peekTimer.current = setTimeout(() => { if (!scOpen.current) setPeek(false) }, 350) }
  useEffect(() => {
    scOpen.current = !!scMenu
    // The shortcut menu closed while the pointer is elsewhere: put the menu away.
    if (!scMenu && autoHide && !overAside.current) hideMenuSoon()
  }, [scMenu]) // eslint-disable-line react-hooks/exhaustive-deps
  // A new page closes it (and the shortcut menu).
  const [seenPath, setSeenPath] = useState(pathname)
  if (seenPath !== pathname) { setSeenPath(pathname); setPeek(false); setScMenu(null) }
  const asideRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!autoHide || !peek) return
    // A tap outside it (touch screens have no pointer leaving) puts it away.
    const away = (e: PointerEvent) => { if (!asideRef.current?.contains(e.target as Node) && !scMenuRef.current?.contains(e.target as Node)) setPeek(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [autoHide, peek])
  useEffect(() => () => clearTimeout(peekTimer.current), [])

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
      {autoHide && !peek && (
        // The edge the pointer touches to bring the menu out; the short gold line shows where it is.
        <div aria-hidden className="fixed left-0 top-0 z-40 hidden h-screen w-2 md:block print:hidden" onPointerEnter={showMenu} onClick={showMenu}>
          <span className="absolute left-0 top-1/2 h-16 w-[3px] -translate-y-1/2 rounded-r-full bg-amber-brand/70" />
        </div>
      )}
      <aside ref={asideRef}
        className={cn('dark rp-sidebar hidden md:flex print:hidden h-screen w-60 shrink-0 flex-col border-r border-sidebar-border text-foreground',
          autoHide ? cn('fixed left-0 top-0 z-40 transition-transform duration-200 ease-out', peek ? 'translate-x-0 shadow-2xl' : '-translate-x-full') : 'sticky top-0')}
        onPointerEnter={() => { hover.onPointerEnter(); overAside.current = true; if (autoHide) showMenu() }}
        onPointerLeave={e => { hover.onPointerLeave(); overAside.current = false; if (autoHide && e.pointerType === 'mouse') hideMenuSoon() }}
        onFocus={autoHide ? showMenu : undefined}
        onBlur={autoHide ? e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hideMenuSoon() } : undefined}>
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

        {/* Nav links: three sections with a short amber line between them (Trae, 11/28/26). Every entry can be dragged
            into any section (Trae, 12/16/26); while dragging, an empty section shows a place to drop. */}
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-2" onDragOver={dragKey ? e => e.preventDefault() : undefined} onDrop={dragKey ? e => drop(e) : undefined}>
          {(surveyOnly ? [1 as NavSection] : [...NAV_SECTIONS]).map((sec, n) => (
            <div key={sec} className="space-y-px" onDragOver={e => overEnd(e, sec)} onDrop={e => drop(e, { section: sec })}>
              {n > 0 && <div aria-hidden className="mx-2.5 my-2 h-px bg-amber-brand/70" />}
              {(surveyOnly ? visibleNavItems : bySection(sec)).map(item => {
            const isActive = !item.toggle && lit(item)
            const kids = item.children ?? []
            const open = isOpen(item)
            const within = !isActive && kidOn(item)   // one of its pages is the open page
            const arrowClass = cn('size-4 shrink-0 text-gray-400 transition-transform', open && 'rotate-180')
            const setOpen = (to: boolean) => { touch(item.key); setOpenLists(o => ({ ...o, [item.key]: to })) }
            return (
              <div key={item.key} draggable={canArrange}
                onDragStart={canArrange ? e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.label); setDragKey(item.key); setScMenu(null) } : undefined}
                onDragOver={canArrange ? e => overRow(e, item) : undefined} onDrop={canArrange ? e => drop(e, dragKey ? spotOn(e, item) : null) : undefined} onDragEnd={canArrange ? endDrag : undefined}
                title={canArrange ? 'Drag to move it. Right-click for more.' : undefined}
                className={cn('relative', canArrange && 'cursor-grab active:cursor-grabbing', dragKey === item.key && 'opacity-40', hiddenSet.has(item.key) && 'opacity-50')}>
              {dropAt?.before === item.key && <div aria-hidden className="pointer-events-none absolute -top-px left-1 right-1 z-10 h-[3px] rounded-full bg-amber-brand" />}
              {item.toggle ? (
                <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} onContextMenu={openScMenu(item.href, item.label, item.key)}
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
                onClick={item.href === '/rpmail' ? e => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && openMailWindow()) e.preventDefault() } : kids.length ? () => setOpen(true) : undefined}
                title={item.href === '/rpmail' ? 'Opens in its own window' : undefined}
                onContextMenu={openScMenu(item.href, item.label, item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(rowClass(isActive, within), kids.length > 0 && 'pr-9')}
              >
                {isActive && <span aria-hidden className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-brand" />}
                {/* Pointing at an entry (or tabbing to it) lights the row and turns its icon gold, so you can see what you are about
                    to open (Trae, 11/24/26). Forms is gold only while it is the open page; the others turn blue. */}
                <item.icon className={iconClass(item, isActive, within)} strokeWidth={isActive ? 2.2 : 1.9} />
                <span className="truncate">{item.label}</span>
                {hiddenSet.has(item.key) && <EyeOff aria-label="hidden" className="ml-auto size-3.5 shrink-0 text-gray-400" />}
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
                    const kidActive = lit(kid)
                    // Two pages on one line (Crew Board / Dispatch): each half is its own link, the open one in bold.
                    if (kid.parts?.length) return (
                      <div key={kid.key} onContextMenu={openScMenu(kid.parts[0].href, kid.label, kid.key)} className={cn(hiddenSet.has(kid.key) && 'opacity-50', 'group relative flex items-center gap-2 rounded-md px-2 py-[5px] text-[13px] transition-colors',
                        kidActive ? 'bg-sidebar-accent text-foreground' : 'text-gray-600 hover:bg-sidebar-accent hover:text-foreground')}>
                        {kidActive && <span aria-hidden className="absolute -left-[9px] top-1 bottom-1 w-[2px] rounded-full bg-amber-brand" />}
                        <kid.icon className={cn('size-4 shrink-0 transition-colors', kidActive ? 'text-gold' : 'text-gray-400 group-hover:text-gold')} strokeWidth={1.9} />
                        <span className="flex min-w-0 items-center gap-1 truncate">
                          {kid.parts.map((part, n) => {
                            const partOn = pathname === part.href || pathname.startsWith(part.href + '/')
                            return (
                              <Fragment key={part.href}>
                                {n > 0 && <span aria-hidden className="text-gray-400">/</span>}
                                <Link href={part.href} aria-current={partOn ? 'page' : undefined} onClick={() => touch(item.key)} onContextMenu={openScMenu(part.href, part.title ?? part.label)}
                                  className={cn('rounded-sm underline-offset-2 hover:text-foreground hover:underline focus-visible:underline', partOn ? 'font-bold text-foreground' : 'font-normal')}>
                                  {part.label}
                                </Link>
                              </Fragment>
                            )
                          })}
                        </span>
                      </div>
                    )
                    return (
                      <Link key={kid.key} href={kid.href} aria-current={kidActive ? 'page' : undefined} onClick={() => touch(item.key)} onContextMenu={openScMenu(kid.href, kid.label, kid.key)}
                        className={cn('group relative flex items-center gap-2 rounded-md px-2 py-[5px] text-[13px] transition-colors', hiddenSet.has(kid.key) && 'opacity-50',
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
              {canArrange && (
                // The end of the section: drop here to put an entry last, or into a section that is empty. Always the same
                // size, so nothing in the menu moves under the pointer when a drag starts.
                <div aria-hidden className={cn('mx-1 rounded-md border border-dashed transition-colors', bySection(sec).length ? 'h-2.5' : 'h-7',
                  !dragKey ? 'border-transparent' : dropAt?.section === sec && !dropAt.before ? 'border-amber-brand bg-amber-brand/20' : 'border-white/15')} />
              )}
            </div>
          ))}
          {(hiddenCount > 0 || showHidden) && (
            <button type="button" onClick={() => setShowHidden(v => !v)}
              className="mt-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-gray-500 transition-colors hover:bg-sidebar-accent hover:text-foreground">
              {showHidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              {showHidden ? 'Done: put hidden entries away' : `Show hidden (${hiddenCount})`}
            </button>
          )}
          {navNote && <p role="status" className="px-2.5 pt-1 text-[11px] text-danger">{navNote}</p>}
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

      {/* The right-click menu. Drawn outside the side menu: a menu that slides (auto-hide) would carry it along. */}
      {scMenu && (
        <div ref={scMenuRef} role="menu" aria-label={`Create a shortcut to ${scMenu.label}`} style={{ left: scMenu.x, top: scMenu.y }}
          className="fixed z-[60] w-60 rounded-xl border border-border bg-card p-1.5 text-sm text-foreground shadow-xl print:hidden">
          <p className="truncate px-2.5 pt-1 text-xs font-semibold text-foreground">{scMenu.label}</p>
          {scMenu.href.startsWith('/') && <>
          <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Create shortcut on</p>
          {SHORTCUT_PLACES.map(p => {
            // Menu bar = an entry of the left menu. A page that already is one has nothing to add.
            const already = p.key === 'bar' && scMenu.top
            const on = already || scOn(p.key, scMenu.href)
            return (
              <button key={p.key} type="button" role="menuitemcheckbox" aria-checked={on} disabled={scPending || already} onClick={() => toggleShortcut(p.key)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-sidebar-accent disabled:opacity-60">
                <Check aria-hidden className={cn('size-4 shrink-0 text-success', !on && 'invisible')} strokeWidth={2.5} />
                <span className="flex-1">{p.label}</span>
                {already ? <span className="text-[11px] text-muted-foreground">in the menu</span> : on && <span className="text-[11px] text-muted-foreground">take off</span>}
              </button>
            )
          })}
          </>}
          {scMenu.key !== '/settings' && (
            <>
              <div aria-hidden className="mx-2 my-1 h-px bg-border" />
              <button type="button" role="menuitem" onClick={() => { if (isPin(scMenu.key)) { toggleShortcut('bar'); return } setHidden(scMenu.key, !hiddenSet.has(scMenu.key)); setScMenu(null) }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-sidebar-accent">
                {hiddenSet.has(scMenu.key) ? <Eye aria-hidden className="size-4 shrink-0 text-muted-foreground" /> : <EyeOff aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
                <span className="flex-1">{isPin(scMenu.key) ? 'Take off the menu' : hiddenSet.has(scMenu.key) ? 'Show in the menu' : 'Hide from the menu'}</span>
              </button>
            </>
          )}
          <p className="px-2.5 pt-1 text-[11px] text-muted-foreground">Drag an entry to move it, into any of the three sections.</p>
          {scNote && <p role="status" className={cn('px-2.5 pb-1 pt-1.5 text-[11px]', scNote.bad ? 'text-danger' : 'text-success')}>{scNote.text}</p>}
        </div>
      )}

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

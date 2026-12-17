import type { AppIcon } from '@/components/icons/solar'
import type { NavItem } from '@/lib/nav-items'

/**
 * Shortcuts (Trae, 12/11/26: "right click on anyone of the menu options and select create shortcut on menu bar, my plate
 * ... or dashboard"). Right-click a page in the main menu and pick where it goes:
 *  - bar:       the Menu bar = the left (navy) menu itself: the page becomes an entry there, in section 1 until it is
 *               dragged elsewhere (Trae, 12/16/26: "the select for the menu bar should put it on the menu bar - the dark
 *               blue to the left"; it used to be a strip of buttons across the top of the page). lib/nav-layout.ts.
 *  - plate:     the squares on My Plate, left of Clock In / Clock Out, square 1 first (right above "My plate")
 *  - dashboard: a square on the Dashboard that moves around like the department squares
 * Stored as page addresses in profiles.ui_prefs.shortcuts, in the order they were made. A shortcut never lets anyone
 * into a page: only pages in the person's own menu can be one, and each page still checks who may open it.
 */
export const SHORTCUT_PLACES = [
  { key: 'bar', label: 'Menu bar' },
  { key: 'plate', label: 'My Plate' },
  { key: 'dashboard', label: 'Dashboard' },
] as const
export type ShortcutPlace = typeof SHORTCUT_PLACES[number]['key']
export type Shortcuts = Partial<Record<ShortcutPlace, string[]>>
export type ShortcutTarget = { href: string; label: string; icon: AppIcon }

/** Most shortcuts one place holds. */
export const MAX_SHORTCUTS = 12

export const isShortcutPlace = (v: unknown): v is ShortcutPlace => SHORTCUT_PLACES.some(p => p.key === v)
export const placeLabel = (p: ShortcutPlace) => SHORTCUT_PLACES.find(x => x.key === p)!.label

const isHref = (v: unknown): v is string => typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') && v.length < 80

/** Anything unexpected in the stored value is dropped, so a bad row never breaks a page. */
export function parseShortcuts(v: unknown): Shortcuts | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const out: Shortcuts = {}
  for (const { key } of SHORTCUT_PLACES) {
    const list = Array.isArray(o[key]) ? [...new Set((o[key] as unknown[]).filter(isHref))].slice(0, MAX_SHORTCUTS) : []
    if (list.length) out[key] = list
  }
  return Object.keys(out).length ? out : undefined
}

/** Puts a page on a place (at the end, so the first one made stays square 1) or takes it off. A full place stays as it is. */
export function setShortcut(s: Shortcuts | undefined, place: ShortcutPlace, href: string, on: boolean): Shortcuts | undefined {
  const now = s?.[place] ?? []
  if (on && (now.includes(href) || now.length >= MAX_SHORTCUTS)) return s
  return parseShortcuts({ ...s, [place]: on ? [...now, href] : now.filter(h => h !== href) })
}

/**
 * Every page a person can make a shortcut to: each entry in their menu, and each page on a split line (Crew Board / Dispatch
 * gives Crew Board and Crew Dispatch). Headings with no page of their own (HR-Employee) are left out.
 */
export function shortcutTargets(sidebar: NavItem[]): ShortcutTarget[] {
  const out = new Map<string, ShortcutTarget>()
  const add = (href: string, label: string, icon: AppIcon) => { if (!out.has(href)) out.set(href, { href, label, icon }) }
  for (const i of sidebar.flatMap(i => (i.toggle ? i.children ?? [] : [i, ...(i.children ?? [])]))) {
    if (i.parts?.length) for (const p of i.parts) add(p.href, p.title ?? p.label, i.icon)
    else add(i.href, i.label, i.icon)
  }
  return [...out.values()]
}

/** The person's shortcuts on a place that they can still open, in the order they made them. */
export function shortcutsFor(s: Shortcuts | undefined, place: ShortcutPlace, targets: ShortcutTarget[]): ShortcutTarget[] {
  const by = new Map(targets.map(t => [t.href, t]))
  return (s?.[place] ?? []).map(h => by.get(h)).filter((t): t is ShortcutTarget => !!t)
}

/** A Dashboard shortcut square's key among the department squares (its place in the person's Dashboard order). */
export const DASH_SHORTCUT = 'sc:'
export const dashShortcutKey = (href: string) => DASH_SHORTCUT + href

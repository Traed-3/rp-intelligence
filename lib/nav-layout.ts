import { byNavGroup, navGroup, type NavItem } from '@/lib/nav-items'
import type { ShortcutTarget } from '@/lib/shortcuts'

/**
 * The person's own arrangement of the main (left) menu (Trae, 12/16/26: "I want to be able to grab each item and move it
 * around on the menu bar ... hide them ... move them into any of the 3 sections"). Stored in profiles.ui_prefs.navLayout:
 *  - order:  every entry's key, top to bottom, as the person last dropped them
 *  - groups: the section (1, 2 or 3) an entry was dropped into, where that differs from its standard one
 * Hidden entries stay in ui_prefs.nav.hidden, as Settings -> Personalize keeps them. Only what the person SEES changes:
 * the entries come from buildNav, which already left out anything they may not open.
 */
export type NavLayout = { order?: string[]; groups?: Record<string, NavSection> }
export const NAV_SECTIONS = [1, 2, 3] as const
export type NavSection = typeof NAV_SECTIONS[number]
const isSection = (v: unknown): v is NavSection => v === 1 || v === 2 || v === 3
const isKey = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 90

/** A page put on the Menu bar (right-click -> Create shortcut on -> Menu bar) is an entry of the left menu with this key. */
export const PIN = 'bar:'
export const isPin = (key: string) => key.startsWith(PIN)
/** New Menu bar entries start in the first section, under Dashboard / RPMail / My Plate. */
const PIN_SECTION: NavSection = 1

/** Anything unexpected in the stored value is dropped, so a bad row never breaks the menu. */
export function parseNavLayout(v: unknown): NavLayout | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const order = Array.isArray(o.order) ? [...new Set(o.order.filter(isKey))].slice(0, 120) : []
  const groups: Record<string, NavSection> = {}
  if (o.groups && typeof o.groups === 'object')
    for (const [k, g] of Object.entries(o.groups as Record<string, unknown>).slice(0, 120)) if (isKey(k) && isSection(g)) groups[k] = g
  const out: NavLayout = {}
  if (order.length) out.order = order
  if (Object.keys(groups).length) out.groups = groups
  return Object.keys(out).length ? out : undefined
}

/** The Menu bar pages as left-menu entries. A page that already is an entry of its own is not shown twice. */
export function pinnedEntries(pins: ShortcutTarget[], sidebar: NavItem[]): NavItem[] {
  const top = new Set(sidebar.filter(i => !i.toggle).map(i => i.href))
  return pins.filter(p => !top.has(p.href)).map(p => ({ key: PIN + p.href, href: p.href, label: p.label, icon: p.icon }))
}

/** The section an entry shows in: where the person dropped it, or its standard one. */
export const sectionOf = (i: NavItem, layout?: NavLayout): NavSection =>
  layout?.groups?.[i.key] ?? (isPin(i.key) ? PIN_SECTION : navGroup(i) as NavSection)

/**
 * Puts the menu entries in sections, top to bottom. With no arrangement of their own the menu is exactly as before
 * (the standard order, and Settings -> Personalize's order for the third section). Once they drag an entry, their order
 * counts everywhere; an entry they have never placed (a new module, a new Menu bar page) goes at the end of its section.
 */
export function arrangeNav(items: NavItem[], layout?: NavLayout, editorOrder?: string[]): NavItem[] {
  const order = layout?.order ?? (layout ? editorOrder : undefined)
  if (!order?.length && !layout?.groups) {
    // Standard: the first two sections keep their fixed order, the third follows Settings -> Personalize; Menu bar pages
    // go at the end of section 1.
    const er = new Map((editorOrder ?? []).map((k, n) => [k, n]))
    const pre = items.map((it, at) => ({ it, r: er.has(it.key) ? er.get(it.key)! : 1000 + at })).sort((a, b) => a.r - b.r).map(x => x.it)
    const std = byNavGroup(pre.filter(i => !isPin(i.key)))
    const pins = pre.filter(i => isPin(i.key))
    const end1 = std.findIndex(i => navGroup(i) !== 1)
    return end1 < 0 ? [...std, ...pins] : [...std.slice(0, end1), ...pins, ...std.slice(end1)]
  }
  const base = arrangeNav(items, undefined, editorOrder)   // the standard order breaks ties for entries never placed
  const rank = new Map((order ?? []).map((k, n) => [k, n]))
  return base
    .map((it, at) => ({ it, s: sectionOf(it, layout), r: rank.has(it.key) ? rank.get(it.key)! : 10_000 + at }))
    .sort((a, b) => a.s - b.s || a.r - b.r)
    .map(x => x.it)
}

/**
 * The arrangement after dropping `key` into `section`, just before `before` (or at the end of the section when `before`
 * is absent). `current` is the menu as shown, top to bottom.
 */
export function dropNav(current: NavItem[], layout: NavLayout | undefined, key: string, section: NavSection, before?: string): NavLayout {
  const keys = current.map(i => i.key).filter(k => k !== key)
  let at = before ? keys.indexOf(before) : -1
  if (at < 0) {
    // End of the section: after the last entry shown in it, or where the section would start.
    const lastIn = current.map(i => i.key).filter(k => k !== key).reduce((n, k, idx) => {
      const it = current.find(c => c.key === k)!
      return sectionOf(it, layout) <= section ? idx + 1 : n
    }, 0)
    at = lastIn
  }
  keys.splice(at, 0, key)
  const groups = { ...(layout?.groups ?? {}) }
  const it = current.find(c => c.key === key)
  const std = it ? (isPin(key) ? PIN_SECTION : navGroup(it)) : section
  if (std === section) delete groups[key]; else groups[key] = section
  return parseNavLayout({ order: keys, groups }) ?? {}
}

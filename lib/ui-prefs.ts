import type { SupabaseClient } from '@supabase/supabase-js'
import { foldMinutes } from './auto-fold'
import { parseClockReminder, type ClockReminder } from '@/lib/time-clock'
import { parseShortcuts, type Shortcuts } from '@/lib/shortcuts'
import { parseNavLayout, type NavLayout } from '@/lib/nav-layout'

/**
 * Per-person layout choices, stored in profiles.ui_prefs and edited on
 * Settings → Personalize. These only change what a person SEES and in what
 * order. They never grant access: every list is filtered by role and module
 * access first, and the choices are applied on top.
 */
export type ListPref = { order?: string[]; hidden?: string[] }
/** How the Dashboard squares look (Trae, 11/23/26). Picked on Settings → Personalize; drawn by components/dashboard/department-card.tsx. */
export const CARD_STYLES = [
  { key: 'gold-icons', label: 'Navy Header, gold icons', desc: 'Navy band across the top, gold icons, gold line under the band.' },
  { key: 'navy-header', label: 'Navy Header', desc: 'The same navy band with white icons.' },
  { key: 'navy-gold', label: 'Navy and Gold', desc: 'White square with a navy bar on top, a short gold line under the title and colored icons.' },
] as const
export type CardStyle = typeof CARD_STYLES[number]['key']
export const DEFAULT_CARD_STYLE: CardStyle = 'gold-icons'
const isCardStyle = (v: unknown): v is CardStyle => CARD_STYLES.some(c => c.key === v)

/**
 * Phone text size (Trae, 12/03/26). Picked on the phone home screen, so every person has it, techs included.
 * It only applies at phone width; the computer screen is never changed. `scale` multiplies the standard size.
 */
export const TEXT_SIZES = [
  { key: 'standard', label: 'Standard', scale: 1 },
  { key: 'large', label: 'Large', scale: 1.12 },
  { key: 'larger', label: 'Larger', scale: 1.24 },
  { key: 'largest', label: 'Largest', scale: 1.36 },
] as const
export type TextSize = typeof TEXT_SIZES[number]['key']
export const DEFAULT_TEXT_SIZE: TextSize = 'standard'
const isTextSize = (v: unknown): v is TextSize => TEXT_SIZES.some(t => t.key === v)

/** `clock_reminder` is the person's own "remind me to clock out" time, set on the Time Clock page (lib/time-clock.ts). */
/** `navFold` = minutes after which an opened list in the main menu (Construction, HR-Employee ...) folds back up by
 *  itself; absent / 0 = never, as it always was (Trae, 12/9/26). Set on Settings -> Personalize. */
/** `shortcuts` = the pages the person put on the Menu bar, My Plate and the Dashboard (lib/shortcuts.ts). `navAutoHide` = the
 *  main menu stays out of sight until the pointer touches the left edge of the screen (Trae, 12/11/26). Both are set
 *  outside the Personalize layout editor, so its save and reset keep them. `navLayout` = the person's own drag-and-drop
 *  arrangement of the left menu (lib/nav-layout.ts, Trae 12/16/26); a save keeps it, Back to standard clears it. */
export type UiPrefs = { dashboard?: ListPref; nav?: ListPref; tabs?: string[]; cardStyle?: CardStyle; textSize?: TextSize; clock_reminder?: ClockReminder; navFold?: number; shortcuts?: Shortcuts; navAutoHide?: boolean; navLayout?: NavLayout }

/** The person's square style, or the standard one. */
export const cardStyleOf = (prefs: UiPrefs): CardStyle => prefs.cardStyle ?? DEFAULT_CARD_STYLE

/** The person's phone text size, or the standard one. */
export const textSizeOf = (prefs: UiPrefs): TextSize => prefs.textSize ?? DEFAULT_TEXT_SIZE

/** The app's standard root size (html in globals.css) and the fixed-pixel text sizes the pages use. */
const ROOT_PX = 17
const FIXED_PX = [10, 11, 13, 15]

/**
 * The style rules for a text size, or '' for standard. Nearly everything in the app is sized from the root,
 * so a bigger root makes text, buttons and spacing grow together. The few fixed-pixel sizes are grown to match.
 * Phone width only (below Tailwind's md).
 */
export function textSizeCss(size: TextSize): string {
  const scale = TEXT_SIZES.find(t => t.key === size)?.scale ?? 1
  if (scale === 1) return ''
  const px = (n: number) => `${Math.round(n * scale * 100) / 100}px`
  return `@media (max-width:767.98px){html{font-size:${px(ROOT_PX)}}${FIXED_PX.map(n => `[class*="text-[${n}px]"]{font-size:${px(n)}}`).join('')}}`
}

/** Most tabs that fit the phone bottom bar next to "More" without crowding. */
export const MAX_TABS = 5

const strings = (v: unknown, max = 40): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length < 80))].slice(0, max) : []

const listPref = (v: unknown): ListPref | undefined => {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const order = strings(o.order), hidden = strings(o.hidden)
  return order.length || hidden.length ? { order, hidden } : undefined
}

/** Anything unexpected in the stored value is dropped, so a bad row can never break a page. */
export function parsePrefs(raw: unknown): UiPrefs {
  if (!raw || typeof raw !== 'object') return {}
  const o = raw as Record<string, unknown>
  const out: UiPrefs = {}
  const d = listPref(o.dashboard); if (d) out.dashboard = d
  const n = listPref(o.nav); if (n) out.nav = n
  const t = strings(o.tabs, MAX_TABS); if (t.length) out.tabs = t
  if (isCardStyle(o.cardStyle) && o.cardStyle !== DEFAULT_CARD_STYLE) out.cardStyle = o.cardStyle
  if (isTextSize(o.textSize) && o.textSize !== DEFAULT_TEXT_SIZE) out.textSize = o.textSize
  const r = parseClockReminder(o.clock_reminder); if (r) out.clock_reminder = r
  const f = foldMinutes(o.navFold); if (f) out.navFold = f
  const sc = parseShortcuts(o.shortcuts); if (sc) out.shortcuts = sc
  if (o.navAutoHide === true) out.navAutoHide = true
  const nl = parseNavLayout(o.navLayout); if (nl) out.navLayout = nl
  return out
}

/**
 * Put a list in the person's order and mark what they hid. Items they have
 * never seen (new modules, new cards) keep their default place at the end and
 * start visible. `locked` keys can be moved but never hidden.
 */
export function arrange<T extends { key: string }>(items: T[], pref?: ListPref, locked: string[] = []): (T & { hidden: boolean })[] {
  const rank = new Map((pref?.order ?? []).map((k, i) => [k, i]))
  const hidden = new Set(pref?.hidden ?? [])
  return items
    .map((item, i) => ({ item, at: rank.has(item.key) ? rank.get(item.key)! : 1000 + i }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => ({ ...item, hidden: hidden.has(item.key) && !locked.includes(item.key) }))
}

export const visible = <T extends { key: string }>(items: T[], pref?: ListPref, locked: string[] = []): T[] =>
  arrange(items, pref, locked).filter(i => !i.hidden)

/** Reads the person's choices. Falls back to defaults on any error so a page never fails over a preference. */
export async function loadUiPrefs(admin: SupabaseClient, profileId: string): Promise<UiPrefs> {
  try {
    const { data, error } = await admin.from('profiles').select('ui_prefs').eq('id', profileId).maybeSingle()
    if (error) return {}
    return parsePrefs((data as { ui_prefs?: unknown } | null)?.ui_prefs)
  } catch {
    return {}
  }
}

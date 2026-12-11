import { describe, expect, it } from 'vitest'
import { buildNav, flatNav } from '@/lib/nav-items'
import { MAX_SHORTCUTS, parseShortcuts, setShortcut, shortcutTargets, shortcutsFor, dashShortcutKey } from '@/lib/shortcuts'
import { parsePrefs } from '@/lib/ui-prefs'

const trae = { role: 'owner', userId: 'u1', blockedModules: [], complianceGranted: true, hasRpmail: true }

describe('menu: Crew Board / Dispatch on one line', () => {
  const construction = buildNav(trae).sidebar.find(i => i.href === '/construction')!
  it('has one Crew line with both pages and no separate Crew Dispatch entry', () => {
    const kids = construction.children!.map(k => k.label)
    expect(kids).toContain('Crew Board / Dispatch')
    expect(kids).not.toContain('Crew Dispatch')
    expect(kids).not.toContain('Crew Board')
    const crew = construction.children!.find(k => k.label === 'Crew Board / Dispatch')!
    expect(crew.parts!.map(p => p.href)).toEqual(['/construction/crew', '/construction/dispatch'])
    expect(crew.match).toEqual(['/construction/crew', '/construction/dispatch'])
  })
})

describe('shortcuts', () => {
  const targets = shortcutTargets(buildNav(trae).sidebar)
  it('offers every menu page, both halves of a split line, and no heading', () => {
    const hrefs = targets.map(t => t.href)
    expect(hrefs).toContain('/construction/crew')
    expect(hrefs).toContain('/construction/dispatch')
    expect(targets.find(t => t.href === '/construction/dispatch')!.label).toBe('Crew Dispatch')
    expect(hrefs).toContain('/compliance')       // under the HR-Employee heading
    expect(hrefs).not.toContain('#hr')
    expect(hrefs.length).toBe(new Set(hrefs).size)
  })
  it('never offers a page outside the person\'s menu', () => {
    const tech = shortcutTargets(buildNav({ role: 'service_tech', userId: 'u2' }).sidebar).map(t => t.href)
    expect(tech).not.toContain('/billing')
    expect(tech).not.toContain('/compliance')
    expect(shortcutsFor({ bar: ['/billing', '/service'] }, 'bar', shortcutTargets(buildNav({ role: 'service_tech', userId: 'u2' }).sidebar)).map(s => s.href)).toEqual(['/service'])
  })
  it('adds to the end, takes off, never doubles and stops at the limit', () => {
    let s = setShortcut(undefined, 'plate', '/construction/crew', true)
    s = setShortcut(s, 'plate', '/service', true)
    s = setShortcut(s, 'plate', '/construction/crew', true)
    expect(s?.plate).toEqual(['/construction/crew', '/service'])
    s = setShortcut(s, 'plate', '/construction/crew', false)
    expect(s?.plate).toEqual(['/service'])
    expect(setShortcut(s, 'plate', '/service', false)).toBeUndefined()
    const full = { bar: Array.from({ length: MAX_SHORTCUTS }, (_, i) => `/p${i}`) }
    expect(setShortcut(full, 'bar', '/one-more', true)).toBe(full)
  })
  it('drops anything odd in the stored value', () => {
    expect(parseShortcuts({ bar: ['/service', 'https://evil.example', '//x', 5, '/service'], plate: 'no', other: ['/x'] })).toEqual({ bar: ['/service'] })
    expect(parsePrefs({ shortcuts: { dashboard: ['/my'] }, navAutoHide: true })).toEqual({ shortcuts: { dashboard: ['/my'] }, navAutoHide: true })
    expect(parsePrefs({ navAutoHide: 'yes' })).toEqual({})
  })
  it('keeps the person\'s order and a Dashboard key per page', () => {
    expect(shortcutsFor({ dashboard: ['/service', '/construction/crew'] }, 'dashboard', targets).map(s => s.label)).toEqual(['Service Dispatch', 'Crew Board'])
    expect(dashShortcutKey('/service')).toBe('sc:/service')
  })
  it('the phone list keeps the split line as one entry', () => {
    expect(flatNav(buildNav(trae).sidebar).filter(i => i.href === '/construction/dispatch')).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { buildNav, byNavGroup } from '@/lib/nav-items'
import { shortcutTargets, shortcutsFor } from '@/lib/shortcuts'
import { arrangeNav, dropNav, parseNavLayout, pinnedEntries, sectionOf, PIN } from '@/lib/nav-layout'
import { parsePrefs } from '@/lib/ui-prefs'

const { sidebar } = buildNav({ role: 'owner', userId: 'u1' })
const keys = (l: { key: string }[]) => l.map(i => i.key)

describe('arranging the left menu (Trae, 12/16/26)', () => {
  it('with no arrangement the menu is exactly as before', () => {
    expect(keys(arrangeNav(sidebar))).toEqual(keys(byNavGroup(sidebar)))
  })

  it('a Menu bar page becomes an entry at the end of section 1, never twice', () => {
    const targets = shortcutTargets(sidebar)
    const child = targets.find(t => !sidebar.some(s => s.href === t.href))!
    const pins = pinnedEntries(shortcutsFor({ bar: [child.href, '/maintenance'] }, 'bar', targets), sidebar)
    expect(keys(pins)).toEqual([PIN + child.href])
    const menu = arrangeNav([...sidebar, ...pins])
    const at = menu.findIndex(i => i.key === PIN + child.href)
    expect(sectionOf(menu[at])).toBe(1)
    expect(sectionOf(menu[at + 1])).toBe(2)
  })

  it('drops an entry into another section, before another entry', () => {
    const menu = arrangeNav(sidebar)
    const layout = dropNav(menu, undefined, '/settings', 1, '/dashboard')
    const next = arrangeNav(sidebar, layout)
    expect(next[0].key).toBe('/settings')
    expect(sectionOf(next[0], layout)).toBe(1)
    expect(layout.groups).toEqual({ '/settings': 1 })
  })

  it('drops at the end of a section, and back home clears the section choice', () => {
    const menu = arrangeNav(sidebar)
    const l1 = dropNav(menu, undefined, '/dashboard', 2)
    const m1 = arrangeNav(sidebar, l1)
    const sec2 = m1.filter(i => sectionOf(i, l1) === 2)
    expect(sec2[sec2.length - 1].key).toBe('/dashboard')
    const l2 = dropNav(m1, l1, '/dashboard', 1, m1[0].key)
    expect(l2.groups?.['/dashboard']).toBeUndefined()
    expect(arrangeNav(sidebar, l2)[0].key).toBe('/dashboard')
  })

  it('moves an entry inside its own section', () => {
    const menu = arrangeNav(sidebar)
    const sec2 = menu.filter(i => sectionOf(i) === 2)
    const layout = dropNav(menu, undefined, sec2[2].key, 2, sec2[0].key)
    const after = arrangeNav(sidebar, layout).filter(i => sectionOf(i, layout) === 2)
    expect(keys(after).slice(0, 3)).toEqual([sec2[2].key, sec2[0].key, sec2[1].key])
  })

  it('a bad stored value never breaks the menu', () => {
    expect(parseNavLayout('x')).toBeUndefined()
    expect(parseNavLayout({ order: [1, '/a', '/a'], groups: { '/a': 9, '/b': 3 } })).toEqual({ order: ['/a'], groups: { '/b': 3 } })
    expect(parsePrefs({ navLayout: { groups: { '/x': 2 } } }).navLayout).toEqual({ groups: { '/x': 2 } })
  })
})

import { describe, expect, it } from 'vitest'
import { cardStyleOf, DEFAULT_CARD_STYLE, parsePrefs } from '@/lib/ui-prefs'
import { dueToFold, foldMinutes, FOLD_CHOICES } from '@/lib/auto-fold'

describe('dashboard square style in Personalize', () => {
  it('keeps a known style and drops anything else', () => {
    expect(parsePrefs({ cardStyle: 'navy-gold' }).cardStyle).toBe('navy-gold')
    expect(parsePrefs({ cardStyle: 'navy-header' }).cardStyle).toBe('navy-header')
    expect(parsePrefs({ cardStyle: 'hot-pink' }).cardStyle).toBeUndefined()
    expect(parsePrefs({ cardStyle: 42 }).cardStyle).toBeUndefined()
  })
  it('does not store the standard style, and falls back to it', () => {
    expect(parsePrefs({ cardStyle: DEFAULT_CARD_STYLE })).toEqual({})
    expect(cardStyleOf({})).toBe(DEFAULT_CARD_STYLE)
    expect(cardStyleOf(parsePrefs({ cardStyle: 'navy-gold' }))).toBe('navy-gold')
  })
})

describe('menu lists that fold back up by themselves (Trae, 12/9/26)', () => {
  it('keeps only the offered times; never (0) is the standard and is not stored', () => {
    expect(parsePrefs({ navFold: 5 }).navFold).toBe(5)
    expect(parsePrefs({ navFold: '15' }).navFold).toBe(15)
    for (const bad of [0, 3, -5, 1e9, 'soon', null, true, [5]]) expect(parsePrefs({ navFold: bad }).navFold).toBeUndefined()
    expect(parsePrefs({ navFold: 0 })).toEqual({})
    expect(FOLD_CHOICES[0]).toBe(0)
    expect(foldMinutes(undefined)).toBe(0)
  })
  it('folds a list only once its time since it was last used is up, and never with 0', () => {
    const t = 1_000_000_000, used = { construction: t - 5 * 60_000, hr: t - 60_000 }
    expect(dueToFold(['construction', 'hr'], used, 5, t)).toEqual(['construction'])
    expect(dueToFold(['construction', 'hr'], used, 1, t)).toEqual(['construction', 'hr'])
    expect(dueToFold(['construction', 'hr'], used, 0, t)).toEqual([])           // Never: acts as it always did
    expect(dueToFold(['service'], used, 1, t)).toEqual([])                       // just seen open: its time starts now
  })
})

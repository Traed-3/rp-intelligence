import { describe, expect, it } from 'vitest'
import { inches, dimWarnings, showIn } from '@/lib/twistlok'
import { num, ullageGallons, opwCalc, droptubeWarnings, cutMarks, inFrac, maxShutoffGallons, splitTankLabel } from '@/lib/droptube'
import { twistlokSection, twistlokPlan, droptubeTank, droptubeLayout } from '@/lib/form-diagram'

describe('Twist-Lok survey', () => {
  it('reads inches the ways a tech types them', () => {
    expect([inches('36'), inches('36.5'), inches('36 1/2'), inches('36-1/2"'), inches('3/4'), inches('36 in')]).toEqual([36, 36.5, 36.5, 36.5, 0.75, 36])
    expect([inches(''), inches(null), inches('about 36'), inches('1/0')]).toEqual([null, null, null, null])
    expect([showIn('36 1/2'), showIn('36"'), showIn('tight'), showIn('')]).toEqual(['36 1/2"', '36"', 'tight', ''])
  })
  it('flags a small manhole, C not below B, and an out-of-round opening, and nothing on a good sump', () => {
    expect(dimWarnings({ dim_a: '36 1/2', dim_b: '8', dim_c: '14', dim_d: '30', dim_e: '30 1/4' })).toEqual([])
    const w = dimWarnings({ dim_a: '35', dim_b: '14', dim_c: '8', dim_d: '30', dim_e: '31' })
    expect(w).toHaveLength(3)
    expect(dimWarnings({ dim_a: 'big', dim_b: null, dim_c: null, dim_d: null, dim_e: null })[0]).toMatch(/does not read as inches/)
  })
})

describe('Droptube installation', () => {
  it('works out 93% of the tank, rounded down, as the procedure example does', () => {
    expect(ullageGallons('12044')).toBe('11,200')
    expect(ullageGallons('12,044 gal')).toBe('11,200')
    expect([ullageGallons(''), ullageGallons('abc'), ullageGallons('0')]).toEqual(['', '', ''])
    expect(num('105"')).toBe(105)
  })
  it('works out the marks for step 3 from A and B', () => {
    expect(cutMarks('132', '105')).toEqual({ valve: '27"', length: '128-1/2"', bottom: '101-1/2"' })
    expect(cutMarks('96 1/2', '80.25')).toEqual({ valve: '16-1/4"', length: '93"', bottom: '76-3/4"' })
    expect(cutMarks('132', '')).toEqual({ valve: '', length: '128-1/2"', bottom: '' })
    expect(cutMarks('100', '120').valve).toBe('')
    expect([inFrac(0.5), inFrac(12.125), inFrac(7.99)]).toEqual(['1/2"', '12-1/8"', '8"'])
    expect(maxShutoffGallons('12,044')).toBe('11,441')
  })
  it('splits a saved tank label back into the tank and grade lists', () => {
    expect(splitTankLabel('Tank 1 RUL')).toEqual({ tank: 'Tank 1', grade: 'RUL', other: false })
    expect(splitTankLabel('tank 2')).toEqual({ tank: 'Tank 2', grade: '', other: false })
    expect(splitTankLabel('PUL')).toEqual({ tank: '', grade: 'PUL', other: false })
    expect(splitTankLabel('North tank, 89 octane').other).toBe(true)
    expect(splitTankLabel(null)).toEqual({ tank: '', grade: '', other: false })
  })
  it('does the OPW worksheet arithmetic and flags a shut-off above 95%', () => {
    expect(opwCalc({ b: '138', d: '18', x_gal: '11,200', y_gal: '12044' })).toEqual({ x: 121.5, pct: 93 })
    expect(opwCalc({})).toEqual({ x: null, pct: null })
    expect(opwCalc({ x_gal: '100', y_gal: '0' }).pct).toBeNull()
    const ok = { dim_a: '132', dim_b: '105', total_gallons: '12044', ullage_gallons: '11,200', opw: {} }
    expect(droptubeWarnings(ok)).toEqual([])
    expect(droptubeWarnings({ ...ok, dim_b: '140' })).toHaveLength(1)
    expect(droptubeWarnings({ ...ok, opw: { x_gal: '11800', y_gal: '12044', d: '12' } })).toHaveLength(2)
  })
})

describe('form drawings', () => {
  it('every shape sits inside its drawing and every measurement letter is drawn', () => {
    for (const [d, letters] of [[twistlokSection(), 'ABC'], [twistlokPlan(), 'DE'], [droptubeTank(), 'A'], [droptubeLayout(), 'AB']] as const) {
      for (const s of d.shapes) {
        const xs = s.k === 'rect' ? [s.x, s.x + s.w] : s.k === 'line' ? [s.x1, s.x2] : s.k === 'circle' ? [s.cx - s.r, s.cx + s.r] : s.k === 'text' ? [s.x] : []
        for (const x of xs) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(d.w) }
      }
      for (const l of letters) expect(d.shapes.some(s => s.k === 'text' && s.text === l && s.dim === l)).toBe(true)
    }
  })
})

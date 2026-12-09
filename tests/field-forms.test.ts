import { describe, expect, it } from 'vitest'
import { inches, dimWarnings, showIn } from '@/lib/twistlok'
import { num, ullageGallons, opwCalc, droptubeWarnings, cutMarks, inFrac, maxShutoffGallons, splitTankLabel } from '@/lib/droptube'
import { type ChartHit, parseChartTable, inchesAt, chartProblems, cleanPoints, chartNum, siteKey, pickChart, linkedSitesText, outOfOrder } from '@/lib/tank-charts'
import { chartsFromModel, tableFromModel, dropTopZeros } from '@/lib/tank-chart-read'
import { PDFDocument } from 'pdf-lib'
import { type OpwWarrantyRow, QUESTION_IDS, CHECK_LISTS as OPW_LISTS, cleanAnswers, cleanChecks, cleanTfa, missingForFinish, sectionsUsed, addressLines, opwWarrantyFileName } from '@/lib/opw-warranty'
import { renderOpwWarrantyPdf, opwUnplaced } from '@/lib/opw-warranty-pdf'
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

describe('Tank charts', () => {
  it('reads a pasted chart, whatever the spacing, and skips headings', () => {
    const { points, skipped } = parseChartTable('INCHES  GALLONS\n104 1/2  11,150\n105,11200\n105.5" = 11,251 gal\n\n106\t11300')
    expect(points).toEqual([[104.5, 11150], [105, 11200], [105.5, 11251], [106, 11300]])
    expect(skipped).toBe(1)
    expect(cleanPoints([[2, 20], [1, 10], [1, 11], ['x', 3], [9999, 1]])).toEqual([[1, 11], [2, 20]])
    expect([chartNum('12,044 gal'), chartNum('96"'), chartNum('abc'), chartNum('')]).toEqual([12044, 96, null, null])
  })
  it('finds the line closest to the 93% gallons, as step 2 says', () => {
    const pts = parseChartTable('104 11100\n105 11205\n106 11310\n120 12044').points
    expect(inchesAt(pts, 11200)).toEqual({ inches: 105, gallons: 11205 })
    expect(inchesAt(pts, 11260)).toEqual({ inches: 106, gallons: 11310 })
    expect(inchesAt(pts, 13000)).toBeNull()
    expect(inchesAt([], 11200)).toBeNull()
  })
  it('never answers with a typo line, and names it', () => {
    const pts = parseChartTable('25 1200\n26 1260\n27 132\n28 1380\n29 1440\n30 9999\n31 1560\n32 1620').points
    expect(outOfOrder(pts)).toEqual([[27, 132], [30, 9999]])
    expect(inchesAt(pts, 140)).toEqual({ inches: 25, gallons: 1200 })
    expect(inchesAt(pts, 9000)).toBeNull()
    expect(chartProblems({ points: pts, capacity_gallons: 1620, diameter_in: 32 })[0]).toMatch(/27" = 132 gal, 30" = 9,999 gal/)
  })
  it('flags a table that does not fit the tank', () => {
    expect(chartProblems({ points: [[1, 10], [2, 8], [120, 12044]], capacity_gallons: 12044, diameter_in: 120 })).toHaveLength(1)
    expect(chartProblems({ points: [[1, 10], [96, 10000]], capacity_gallons: 12044, diameter_in: 120 })).toHaveLength(2)
    expect(chartProblems({ points: [[1, 10], [120, 12044]], capacity_gallons: 12044, diameter_in: 120 })).toEqual([])
  })
  it('stops a chart where it prints 0 past the full mark', () => {
    expect(dropTopZeros([[0, 0], [0.125, 1], [95.75, 6048], [95.875, 0], [96, 0]])).toEqual([[0, 0], [0.125, 1], [95.75, 6048]])
    expect(dropTopZeros([[0, 0], [1, 5]])).toEqual([[0, 0], [1, 5]])
  })
  it('only trusts chart lines from the reader that are exactly inches,gallons', () => {
    expect(tableFromModel('104.5,11150\n105,11200\nabout 106,11300\n107\n108,11500,extra\n,5')).toEqual([[104.5, 11150], [105, 11200]])
    const [c] = chartsFromModel({ charts: [{ title: ' 12K DW ', manufacturer: '', capacity_gallons: null, diameter_in: 0, length_in: null, page: 2.5, table: '1,10\n120,12044' }, { title: 'x', table: '' }] })
    expect(c).toMatchObject({ title: '12K DW', manufacturer: null, capacity_gallons: 12044, diameter_in: 120, page: null })
    expect(chartsFromModel({ charts: [{ title: 'X', capacity_gallons: 12000, diameter_in: 120, table: '1,10\n118.375,11904' }] })[0]).toMatchObject({ capacity_gallons: 11904, nominal_gallons: 12000, diameter_in: 118.375 })
    expect(chartsFromModel({ charts: 'no' })).toEqual([])
    expect(chartsFromModel(null)).toEqual([])
  })
})

describe('Tank charts and the sites that use them', () => {
  const hit = (id: string, cap: number, siteTanks?: string[]): ChartHit => ({ id, title: id, manufacturer: null, size: `${cap} gal`, diameter_in: 120, hasTable: true, hasFile: false, capacity_gallons: cap, nominal_gallons: null, capacity: String(cap), actual: null, b: '105', bGallons: '11,200', ...(siteTanks ? { siteTanks } : {}) })
  it('spells a site number the way the database does', () => {
    expect([siteKey('SU -1800 (80015635)'), siteKey('su 1800'), siteKey('SU-5201A'), siteKey('1600-CPG'), siteKey('Wawa 8659'), siteKey(' 34006 '), siteKey('12345 / 40051'), siteKey('--'), siteKey(null)])
      .toEqual(['SU1800', 'SU1800', 'SU5201A', 'CPG1600', 'WAWA8659', '34006', '40051', null, null])
  })
  it('offers the site\'s charts first and uses the one for this tank by itself', () => {
    const site = [hit('a', 12044, ['Tank 1 RUL']), hit('b', 12044, ['Tank 2 PUL']), hit('c', 8000, ['Tank 3 DSL'])]
    const gallons = [hit('b', 12044), hit('z', 12044)]
    const r = pickChart(site, gallons, { pickedId: null, tankLabel: 'tank 2  pul', totalGallons: 12044 })
    expect(r.all.map(h => h.id)).toEqual(['a', 'b', 'c', 'z'])
    expect(r.picked?.id).toBe('b')
    // no tank named, or the gallons typed are another tank's: nothing is used without a tap
    expect(pickChart(site, gallons, { pickedId: null, tankLabel: '', totalGallons: 12044 }).picked).toBeNull()
    expect(pickChart(site, [], { pickedId: null, tankLabel: 'Tank 3 DSL', totalGallons: 12044 }).picked).toBeNull()
    // the tech's own pick always wins; one gallons match alone is still the chart
    expect(pickChart(site, gallons, { pickedId: 'z', tankLabel: 'Tank 2 PUL', totalGallons: 12044 }).picked?.id).toBe('z')
    expect(pickChart([], [hit('z', 12044)], { pickedId: null, tankLabel: '', totalGallons: 12044 }).picked?.id).toBe('z')
    // the tech typed the nominal size (12,000) of the site's 11,904 gallon tank
    const nominal = [{ ...hit('n', 11904, ['Tank 1 RUL']), nominal_gallons: 12000 }]
    expect(pickChart(nominal, [], { pickedId: null, tankLabel: 'Tank 1 RUL', totalGallons: 12000 }).picked?.id).toBe('n')
  })
  it('lists a chart\'s sites on one line', () => {
    const l = (site_number: string, tank_label: string | null) => ({ site_number, site_key: siteKey(site_number), tank_label })
    expect(linkedSitesText([l('34006', 'Tank 2 PUL'), l('34006', 'Tank 1 RUL'), l('SU-13400', null), l('su 13400', null)])).toBe('34006 (Tank 1 RUL, Tank 2 PUL) · SU-13400')
    expect(linkedSitesText([l('1', null), l('2', null), l('3', null)], 2)).toBe('1 · 2 · +1 more')
  })
})

describe('OPW warranty registration', () => {
  const blank = (): OpwWarrantyRow => ({ id: 'x', company_id: 'c', site_number: '11012', store_name: 'Global', site_address: '1401 Dorsey Rd, Hanover, MD 21076',
    install_date: '2025-06-16', distributor: null, contractor_name: 'Rappahannock Petroleum LLC', contractor_address: '225 Ritter Rd', contractor_city: 'Winchester, VA 22602',
    contractor_email: null, contractor_fax: null, contractor_phone: null, cert_expiration: null, answers: {}, tfa_count: null,
    pipe_sizes: [], pipe_date_code: null, pipe_types: [], fittings: [], fuels: [], fuel_other: null, signature: 'data:image/png;base64,AAAA', signed_at: null, sign_date: '2025-06-16',
    status: 'draft', completed_at: null, emailed_to: null, emailed_at: null, created_by: null, created_at: '', updated_at: '' })
  it('keeps only answers and boxes the paper has', () => {
    expect(cleanAnswers({ ts1: 'yes', fp16: 'no', fp99: 'yes', ds1: 'maybe', ts3: 'yes' })).toEqual({ ts1: 'yes', fp16: 'no' })
    expect(cleanAnswers(null)).toEqual({})
    expect(cleanChecks('pipe_sizes', ['4', '1-1/2', '6'])).toEqual(['1-1/2', '4'])
    expect([cleanTfa('2'), cleanTfa('3'), cleanTfa(null)]).toEqual(['2', null, null])
  })
  it('lets a section that was not part of the job stay blank, but not the whole sheet', () => {
    expect(missingForFinish(blank())).toEqual(['At least one section of questions'])
    const piping = { ...blank(), answers: { fp6: 'yes' as const, fp16: 'no' as const }, pipe_sizes: ['1-1/2'], fuels: ['other'] }
    expect(sectionsUsed(piping)).toEqual(['Flexible Piping'])
    expect(missingForFinish(piping)).toEqual(['What the "Other" fuel is'])
    expect(missingForFinish({ ...piping, fuel_other: 'E85', signature: null })).toEqual(["Contractor's signature (sign in the box under the form)"])
    expect(sectionsUsed({ ...blank(), tfa_count: '1' })).toEqual(['Tank Sumps, Transition Sumps & Manhole Covers'])
  })
  it('has a place on the sheet for every question and box, and prints one page', async () => {
    expect(new Set(QUESTION_IDS).size).toBe(QUESTION_IDS.length)
    expect(addressLines('1401 Dorsey Rd, Hanover, MD 21076')).toEqual(['1401 Dorsey Rd', 'Hanover, MD 21076'])
    expect(addressLines('1401 Dorsey Rd')).toEqual(['1401 Dorsey Rd', ''])
    const every = { ...blank(), answers: Object.fromEntries(QUESTION_IDS.map(q => [q, 'yes' as const])), tfa_count: '2', fuel_other: 'E85 “blend”',
      pipe_sizes: OPW_LISTS[0].options.map(o => o.value), pipe_types: OPW_LISTS[1].options.map(o => o.value), fittings: OPW_LISTS[2].options.map(o => o.value), fuels: OPW_LISTS[3].options.map(o => o.value) }
    expect(opwUnplaced()).toEqual([])
    const pdf = await renderOpwWarrantyPdf(every)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1)
    expect(opwWarrantyFileName(every)).toBe('11012 OPW Warranty Registration 2025-06-16.pdf')
  })
})

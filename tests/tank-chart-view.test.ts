import { describe, it, expect } from 'vitest'
import { chartPages, inchFraction, MAX_CHART_PAGES, type ChartPoint } from '@/lib/tank-charts'
import { sheetPages } from '@/lib/tank-chart-sheet-pdf'

describe('Tank chart pages to show', () => {
  it('a one-chart file is shown whole', () => {
    expect(chartPages(1, [], 2)).toEqual([0, 1])
    expect(chartPages(null, [], 2)).toEqual([0, 1])
  })
  it('a chart book is cut at the next chart', () => {
    // 38646: 20,000 gal on page 1, 12,000 on page 3, 8,000 on page 5, six pages in all
    expect(chartPages(1, [3, 5], 6)).toEqual([0, 1])
    expect(chartPages(3, [1, 5], 6)).toEqual([2, 3])
    expect(chartPages(5, [1, 3], 6)).toEqual([4, 5])
  })
  it('several charts on the same page share it', () => {
    expect(chartPages(2, [2, 2, 2], 3)).toEqual([1, 2])
  })
  it('a page past the end of the file starts at the first page', () => {
    expect(chartPages(9, [], 3)).toEqual([0, 1, 2])
  })
  it('never more than the cap', () => {
    expect(chartPages(1, [], 40)).toHaveLength(MAX_CHART_PAGES)
  })
  it('an empty file has no pages', () => {
    expect(chartPages(1, [], 0)).toEqual([])
  })
})

describe('Inches as a tank chart prints them', () => {
  it('whole inches and sixteenths', () => {
    expect(inchFraction(47)).toBe('47')
    expect(inchFraction(10.375)).toBe('10-3/8')
    expect(inchFraction(0.0625)).toBe('0-1/16')
    expect(inchFraction(118.5)).toBe('118-1/2')
    expect(inchFraction(3.75)).toBe('3-3/4')
  })
  it('anything off a sixteenth keeps its decimals', () => {
    expect(inchFraction(10.3)).toBe('10.3')
  })
})

describe('Chart sheet layout', () => {
  const pts = (n: number): ChartPoint[] => Array.from({ length: n }, (_, k) => [k / 8, k * 10] as ChartPoint)
  it('a 10 ft chart in eighths fits on three pages, top to bottom then across', () => {
    const pages = sheetPages(pts(947))
    expect(pages.length).toBe(3)
    expect(pages[0][0][0]).toEqual([0, 0])
    expect(pages[0][1][0][0]).toBe(56 / 8)
    expect(pages.flat(2).length).toBe(947)
  })
  it('no lines = no pages', () => {
    expect(sheetPages([])).toEqual([])
  })
})

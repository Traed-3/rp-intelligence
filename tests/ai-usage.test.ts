import { describe, expect, it } from 'vitest'
import { costOf, modelLabel, summarizeUsage } from '@/lib/ai-usage'

describe('costOf', () => {
  it('prices Opus 5.5 at $4 in / $20 out per million tokens', () => {
    expect(costOf('claude-opus-5-5', { input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBe(24)
  })
  it('prices Sonnet 5 at $2 / $10, cache reads at a tenth and cache writes at 1.25x the input price', () => {
    expect(costOf('claude-sonnet-5', { input_tokens: 1_000_000 })).toBe(2)
    expect(costOf('claude-sonnet-5', { cache_read_input_tokens: 1_000_000 })).toBe(0.2)
    expect(costOf('claude-sonnet-5', { cache_creation_input_tokens: 1_000_000 })).toBe(2.5)
  })
  it('does not mistake Opus 5.5 for Opus 5, and prices an unknown model as Opus', () => {
    expect(modelLabel('claude-opus-5-5')).toBe('Opus 5.5')
    expect(modelLabel('claude-opus-5')).toBe('Opus 5')
    expect(costOf('claude-new-thing', { output_tokens: 1_000_000 })).toBe(25)
  })
  it('treats missing or bad numbers as zero', () => {
    expect(costOf('claude-sonnet-5', null)).toBe(0)
    expect(costOf('claude-sonnet-5', { input_tokens: -5, output_tokens: NaN })).toBe(0)
  })
})

describe('summarizeUsage', () => {
  it('totals by feature (biggest cost first), model and day', () => {
    const s = summarizeUsage([
      { day: '2026-12-09', feature: 'service_ticket', model: 'claude-sonnet-5', calls: 10, input_tokens: 100, output_tokens: 10, cache_read_tokens: 50, cache_write_tokens: 0, cost_usd: 1 },
      { day: '2026-12-10', feature: 'tank_chart', model: 'claude-opus-5-5', calls: 2, input_tokens: 500, output_tokens: 90, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 3 },
      { day: '2026-12-10', feature: 'service_ticket', model: 'claude-sonnet-4-6', calls: 1, input_tokens: 10, output_tokens: 1, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 0.5 },
    ])
    expect(s.total).toEqual({ calls: 13, cost: 4.5, input: 610, output: 101 })
    expect(s.byFeature.map(f => f.feature)).toEqual(['tank_chart', 'service_ticket'])
    expect(s.byFeature[1].models).toEqual(['Sonnet 5', 'Sonnet 4.6'])
    expect(s.byFeature[0].share).toBeCloseTo(3 / 4.5)
    expect(s.byDay.map(d => d.day)).toEqual(['2026-12-10', '2026-12-09'])
    expect(s.byModel[0].label).toBe('Opus 5.5')
  })
})

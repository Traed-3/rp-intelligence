import { describe, expect, it } from 'vitest'
import { jobChoices, scopeLine } from '@/lib/job-choice'

// Two open jobs at one site looked the same on the iPhone (Trae 12/16/26): the picker must tell them apart.
const rows = [
  { id: 'a', site_number: '40312', job_number: '40312-26', work_order_number: 'WOT1320604', gas_brand: '7-Eleven', stage: 'material_ordering', scope_of_work: 'UDC 3/4 failed compliance testing.' },
  { id: 'b', site_number: '40312', job_number: '40312-26A', work_order_number: 'WOT2178967', gas_brand: '7-Eleven', stage: 'invoicing', scope_of_work: 'Dispenser #9/10 shear valve broken' },
  { id: 'c', site_number: 'SU-1800', job_number: 'SU-1800-26', work_order_number: null, gas_brand: 'Sunoco', stage: 'permitting', scope_of_work: null, state: 'VA' },
]

describe('jobChoices', () => {
  it('puts the WO# beside the site and the job #, stage and scope underneath', () => {
    const [a, b] = jobChoices(rows)
    expect(a.title).toBe('40312 · WOT1320604')
    expect(b.title).toBe('40312 · WOT2178967')
    expect(a.sub).toBe('40312-26 · 7-Eleven · Ordering materials · UDC 3/4 failed compliance testing.')
    expect(b.sub).toContain('40312-26A')
  })

  it('counts the open jobs that share a site, whatever the case', () => {
    const c = jobChoices([...rows, { id: 'd', site_number: 'su-1800', job_number: 'SU-1800-26B', stage: 'in_progress' }])
    expect(c.map(x => x.siblings)).toEqual([2, 2, 2, 2])
    expect(jobChoices(rows)[2].siblings).toBe(1)
  })

  it('gives the outside-surveyor role only the site, job #, brand and state', () => {
    const [a] = jobChoices(rows, { limited: true })
    expect(a.title).toBe('40312')
    expect(a.sub).toBe('40312-26 · 7-Eleven')
    expect(a.hay).not.toContain('wot')
    expect(a.hay).not.toContain('udc')
  })

  it('never sends the bracketed office notes, not even in the search text', () => {
    const [c] = jobChoices([{ id: 'x', site_number: '28960', scope_of_work: 'Canopy poles\n[Bid package from Paul, 804-930-7012] more' }])
    expect(c.hay).not.toContain('804-930-7012')
    expect(c.hay).toContain('canopy poles')
  })

  it('shows the state when there is one and skips empty parts', () => {
    expect(jobChoices(rows)[2]).toMatchObject({ title: 'SU-1800', sub: 'SU-1800-26 · Sunoco · VA · Permitting' })
  })

  it('finds a job by WO#, job # or words of the scope', () => {
    const [a, b] = jobChoices(rows)
    expect(a.hay).toContain('wot1320604')
    expect(b.hay).toContain('shear valve')
  })
})

describe('scopeLine', () => {
  it('drops bracketed office notes, squeezes lines and cuts long scope', () => {
    expect(scopeLine('Canopy pole center to center\n[Bid package 9/24/26 from Paul]')).toBe('Canopy pole center to center')
    const long = scopeLine('x'.repeat(200), 20)
    expect(long).toHaveLength(20)
    expect(long.endsWith('…')).toBe(true)
  })
})

describe('jobChoices order', () => {
  it('keeps the given order but puts a site\'s jobs together in job-number order', () => {
    const c = jobChoices([
      { id: '1', site_number: '40312', job_number: '40312-26A' },
      { id: '2', site_number: '10654', job_number: '10654-26' },
      { id: '3', site_number: '40312', job_number: '40312-26' },
      { id: '4', site_number: 'SU-1800', job_number: 'SU-1800-26B' },
    ])
    expect(c.map(x => x.id)).toEqual(['3', '1', '2', '4'])
  })
})

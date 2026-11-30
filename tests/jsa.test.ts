import { describe, expect, it } from 'vitest'
import { JSA_LIBRARY } from '@/lib/jsa-library'
import { sheetsFor, requiredPpe, requiredTraining, chemicalsFor, cleanExtra, missingForFinish, ppeOf, jsaFileName, HAZARDS, CONTROLS } from '@/lib/jsa'

describe('JSA library (Tony Baker\'s sheets)', () => {
  it('has all 19 sheets, each with numbered tasks, and every hazard has a control', () => {
    expect(JSA_LIBRARY).toHaveLength(19)
    expect(new Set(JSA_LIBRARY.map(s => s.ref)).size).toBe(19)
    for (const s of JSA_LIBRARY) {
      expect(s.title, s.ref).toBeTruthy()
      expect(s.tasks.length, s.ref).toBeGreaterThan(0)
      for (const t of s.tasks) {
        expect(t.task, s.ref).toBeTruthy()
        expect(t.hazards.length, `${s.ref} ${t.task}`).toBeGreaterThan(0)
        for (const h of t.hazards) expect(h.controls.length, `${s.ref} ${t.task} ${h.hazard}`).toBeGreaterThan(0)
      }
    }
  })
  it('matches the paper on the sheets checked by hand', () => {
    const by = (ref: string) => JSA_LIBRARY.find(s => s.ref === ref)!
    expect(by('002').title).toBe('Concrete Cutting')
    expect(by('002').tasks.map(t => t.hazards.length)).toEqual([1, 6])
    expect(by('002').training).toEqual(['Training on concrete saw'])
    expect(by('020').tasks).toHaveLength(21)
    expect(by('5033').tasks.map(t => t.task)).toContain('Lock out/Tag out')
    expect(by('018').tasks[8]).toMatchObject({ task: 'Screed concrete to even out with grade', hazards: [{ hazard: 'Chemicals', notes: 'Silica' }] })
    expect(by('017').tasks[4].hazards[0].hazard).toBe('Airborne Particles (Debris/Dust/Smoke)')
    expect(HAZARDS).toContain('Fall (From Height)')
    expect(CONTROLS).not.toContain('No controls necessary')
  })
})

describe('JSA rules', () => {
  it('keeps the library order and drops numbers that are not sheets', () => {
    expect(sheetsFor(['018', '002', 'nope']).map(s => s.ref)).toEqual(['002', '018'])
    expect(sheetsFor(null)).toEqual([])
  })
  it('builds Required PPE from the sheet lists plus PPE named in the table and in site rows', () => {
    expect(ppeOf('PPE: Head Protection (Hard Hat, Bump Cap)')).toBe('Head Protection')
    expect(ppeOf('Buddy System')).toBeNull()
    // Tank Installation's own list is blank on the paper, but its table calls for PPE.
    const tank = sheetsFor(['004'])
    expect(tank[0].ppe).toEqual([])
    expect(requiredPpe(tank)).toContain('Fall Arrest Equipment')
    const ppe = requiredPpe(sheetsFor(['002']), [{ task: 'x', hazard: 'y', control: 'PPE: Head Protection (Hard Hat, Bump Cap)' }])
    expect(ppe[0]).toBe('Head Protection')
    expect(new Set(ppe).size).toBe(ppe.length)
    // The fiberglass sheet's "Protective Clothing (Full White suit...)" stands in for plain Protective Clothing.
    expect(requiredPpe(sheetsFor(['019'])).filter(p => p.startsWith('Protective Clothing'))).toHaveLength(1)
  })
  it('lists training and one line per chemical', () => {
    expect(requiredTraining(sheetsFor(['002', '003']))).toHaveLength(3)
    const chem = chemicalsFor(sheetsFor(['002', '014', '5033']))
    expect(chem.filter(c => c.name.toLowerCase() === 'gasoline')).toHaveLength(1)
    expect(chem.find(c => c.name.toLowerCase() === 'gasoline')!.desc).toMatch(/Flash point/)
  })
  it('cleans site-specific rows and says what a JSA still needs', () => {
    expect(cleanExtra([{ task: ' Traffic ', hazard: '', control: '' }, { task: '', hazard: '', control: ' ' }, 'junk', null])).toEqual([{ task: 'Traffic', hazard: '', control: '' }])
    expect(cleanExtra('nope')).toEqual([])
    expect(missingForFinish({ site_number: null, store_name: null, prepared_by: '', templates: [], extra: [], crew: [] })).toHaveLength(4)
    expect(missingForFinish({ site_number: '34006', store_name: null, prepared_by: 'Tony Baker', templates: ['002'], extra: [], crew: [{ name: 'A', signature: 'x', signed_at: 'y' }] })).toEqual([])
    expect(jsaFileName({ site_number: '16335', store_name: null, jsa_date: '2024-09-04' })).toBe('JSA 16335 2024-09-04.pdf')
  })
})

import { describe, expect, it } from 'vitest'
import { type CrewPerson, crewLine, isFieldTitle, isTruckCode, misreadsToLearn, names, readNames, singleBoxToken } from '@/lib/ticket-names'

const glen: CrewPerson = { id: 'g', name: 'Glen Blankenship', initials: 'GB', alts: [], email: 'gblankenship.rp@gmail.com', active: true }
const drew: CrewPerson = { id: 'd', name: 'Andrew Lewis', initials: 'DML', alts: ['DL'], email: 'drewlewis.rp@gmail.com', active: true }
const jonathan: CrewPerson = { id: 'j', name: 'Jonathan Smith', initials: 'JBS', alts: [], email: null, active: true }

describe('truck numbers', () => {
  it('is a letter, sometimes doubled, then its place in the alphabet', () => {
    for (const t of ['E5', 'F6', 'H8', 'L12', 'BB2', 'JJ10', 'OO15', 'QQ17', 'aa1']) expect(isTruckCode(t)).toBe(true)
  })
  it('is not initials or a misread that only looks like one', () => {
    for (const t of ['E15', 'GB', '6B', 'F7', 'AB2', 'J10A', '613']) expect(isTruckCode(t)).toBe(false)
  })
})

describe('one set of initials in a box', () => {
  it('reads one set, as written', () => {
    expect(singleBoxToken('6B')).toBe('6B')
    expect(singleBoxToken(' g.b. ')).toBe('GB')
    expect(singleBoxToken('E15')).toBe('E15')
  })
  it('gives nothing for several people, a truck, one letter or an empty box', () => {
    expect(singleBoxToken('GB DML')).toBeNull()
    expect(singleBoxToken('AE, BC')).toBeNull()
    expect(singleBoxToken('E5')).toBeNull()
    expect(singleBoxToken('G')).toBeNull()
    expect(singleBoxToken('')).toBeNull()
    expect(singleBoxToken(null)).toBeNull()
  })
})

describe('does a read name this person', () => {
  it('by first and last name', () => {
    expect(names('Glen Blankenship', glen)).toBe(true)
    expect(names('Austin Eglinger, Glen Blankenship', glen)).toBe(true)
    expect(names('Elijah Smith', jonathan)).toBe(false)
    expect(names('Ernie Lewis', drew)).toBe(false)
  })
  it('by their own initials standing alone', () => {
    expect(names('JBS, GB, DML', jonathan)).toBe(true)
    expect(names('DL', drew)).toBe(true)
    expect(names('GBX', glen)).toBe(false)
  })
  it('checks both boxes', () => {
    expect(readNames({ technician_name: 'Austin Eglinger', helper: 'Glen Blankenship' }, glen)).toBe(true)
    expect(readNames({ technician_name: 'Austin Eglinger', helper: null }, glen)).toBe(false)
  })
})

describe('what is learned', () => {
  it('learns the letters a correct read saw in the sender\'s box', () => {
    expect(misreadsToLearn(glen, { technician_name: 'Glen Blankenship', mechanic_as_written: '6B' })).toEqual(['6B'])
  })
  it('learns nothing when the box already says his initials', () => {
    expect(misreadsToLearn(glen, { technician_name: 'Glen Blankenship', mechanic_as_written: 'GB' })).toEqual([])
    expect(misreadsToLearn(drew, { technician_name: 'Andrew Lewis', mechanic_as_written: 'DL' })).toEqual([])
  })
  it('learns the first read\'s letters when a second look found him in that box', () => {
    const first = { technician_name: 'Austin Eglinger', mechanic_as_written: 'E15' }
    const second = { technician_name: 'Glen Blankenship', helper: 'Austin Eglinger', mechanic_as_written: 'GB' }
    expect(misreadsToLearn(glen, second, first)).toEqual(['E15'])
  })
  it('learns from the helper box when he is the helper', () => {
    expect(misreadsToLearn(glen, { technician_name: 'Austin Eglinger', helper: 'Glen Blankenship', helper_as_written: '613' })).toEqual(['613'])
  })
  it('learns nothing when the read does not name the sender', () => {
    expect(misreadsToLearn(glen, { technician_name: 'Austin Eglinger', mechanic_as_written: 'E15' })).toEqual([])
  })
  it('learns nothing from a box with several people or a truck number', () => {
    expect(misreadsToLearn(glen, { technician_name: 'Glen Blankenship', mechanic_as_written: '6B DML' })).toEqual([])
    expect(misreadsToLearn(glen, { technician_name: 'Glen Blankenship', mechanic_as_written: 'E5' })).toEqual([])
  })
})

describe('crew list', () => {
  it('keeps field people and leaves office cards out', () => {
    expect(isFieldTitle('Construction Tech')).toBe(true)
    expect(isFieldTitle('Construction Tech — Field Surveyor')).toBe(true)
    expect(isFieldTitle('Construction Superintendent')).toBe(true)
    expect(isFieldTitle('Service Tech')).toBe(true)
    expect(isFieldTitle(null)).toBe(false)
    expect(isFieldTitle('Shop Technician')).toBe(false)
  })
  it('lists the short forms and marks former people last', () => {
    const gone: CrewPerson = { id: 'x', name: 'Jesse Franks', initials: 'JF', alts: [], email: null, active: false }
    expect(crewLine([gone, drew, glen])).toBe('DML or DL = Andrew Lewis; GB = Glen Blankenship; JF = Jesse Franks (no longer with the company)')
  })
})

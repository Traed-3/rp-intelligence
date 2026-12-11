import { describe, expect, it } from 'vitest'
import { buildRoster, canonInitials, crewName, entryCrew, initialsOf, type Roster, type RosterPerson } from '@/lib/crew-board'

const people: RosterPerson[] = [
  { initials: 'JBS', name: 'Jonathan Smith', title: 'Construction Tech', email: 'jsmith@example.com' },
  { initials: 'DL', name: 'Andrew Lewis', title: 'Construction Tech', email: null },
]
const roster: Roster = {
  byInitials: new Map(people.map(p => [p.initials, p])),
  people,
  byEmail: new Map(people.filter(p => p.email).map(p => [p.email!.toLowerCase(), p])),
  byName: new Map(people.map(p => [p.name.toLowerCase(), p])),
  fieldCrew: people,
}

describe('crew board', () => {
  it('names the initials on file and leaves unknown ones as typed', () => {
    expect(crewName(roster, 'jbs')).toBe('Jonathan Smith')
    expect(crewName(roster, 'ZZ')).toBe('ZZ')
  })
  it('finds a dispatch person by email, then by name, then makes initials from the name', () => {
    expect(initialsOf(roster, { name: 'Jon Smith', email: 'JSmith@example.com', profile_id: null })).toBe('JBS')
    expect(initialsOf(roster, { name: 'Andrew Lewis', email: null, profile_id: null })).toBe('DL')
    expect(initialsOf(roster, { name: 'Pat New Hire - Admin', email: null, profile_id: null })).toBe('PNH')
  })
  it("uses the schedule's own initials first, else the dispatch card for that site and day", () => {
    const cards = new Map([['2026-12-08|su8001', ['EL', 'TW']]])
    expect(entryCrew({ schedule_date: '2026-12-08', site_number: 'SU-8001', crew: ['JBS'] }, null, cards)).toEqual(['JBS'])
    expect(entryCrew({ schedule_date: '2026-12-08', site_number: 'SU 8001', crew: null }, null, cards)).toEqual(['EL', 'TW'])
    expect(entryCrew({ schedule_date: '2026-12-09', site_number: null, crew: [] }, 'SU-8001', cards)).toEqual([])
  })
  it('lets a crew set on the Crew Board win over the schedule initials, even when it is nobody', () => {
    const cards = new Map([['2026-12-08|su8001', ['EL', 'TW']]])
    const board = new Map([['2026-12-08|su8001', ['DL']], ['2026-12-08|34006', [] as string[]]])
    expect(entryCrew({ schedule_date: '2026-12-08', site_number: 'SU-8001', crew: ['JBS'] }, null, cards, board)).toEqual(['DL'])
    expect(entryCrew({ schedule_date: '2026-12-08', site_number: '34006', crew: ['JBS'] }, null, cards, board)).toEqual([])
    expect(entryCrew({ schedule_date: '2026-12-09', site_number: 'SU-8001', crew: ['JBS'] }, null, cards, board)).toEqual(['JBS'])
  })
  it('shows everyone by their truck-log initials and still reads the Master Schedule ones', () => {
    const r = buildRoster([
      { name: 'Andrew "Drew" Lewis', title: 'Construction Tech', email: 'drewlewis.rp@gmail.com', initials: 'DML', alt_initials: ['DL'] },
      { name: 'Cedric Hardy', title: 'Construction Tech', email: null, initials: 'CDH', alt_initials: ['CD', 'CH'] },
      { name: 'Trenton Burks-Bower', title: 'Construction Tech', email: null, initials: 'TDB', alt_initials: ['TB', 'DL'] },
      { name: 'Chris Hullihen', title: 'Assistant Service Manager', email: null, initials: 'CH' },
    ])
    expect(r.people.map(p => p.initials)).toEqual(['DML', 'CDH', 'CH', 'TDB'])
    expect(canonInitials(r, 'dl')).toBe('DML')
    expect(canonInitials(r, 'TB')).toBe('TDB')
    expect(canonInitials(r, 'CD')).toBe('CDH')
    expect(canonInitials(r, 'CH')).toBe('CH')          // someone's own initials win over another person's older ones
    expect(canonInitials(r, 'ZZ')).toBe('ZZ')
    expect(crewName(r, 'DL')).toBe('Andrew Lewis')
    expect(entryCrew({ schedule_date: '2026-12-09', site_number: '18467', crew: ['DL', 'TB', 'DML'] }, null, new Map(), undefined, r)).toEqual(['DML', 'TDB'])
  })
})

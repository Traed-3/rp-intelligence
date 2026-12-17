import { describe, expect, it } from 'vitest'
import { baseOf, buildBoard, deptOf, deskOf, doingOf, homeOf, isMoving, placeOf, type BoardEntry } from '@/lib/clock-board'

const NOW = new Date('2026-12-08T20:00:00Z')                       // 3:00 PM Eastern
const e = (o: Partial<BoardEntry> & { profile_id: string; name: string }): BoardEntry => ({
  id: o.profile_id + (o.clock_out ? '-out' : '-in'), clock_in: '2026-12-08T12:00:00Z', clock_out: null, total_minutes: null, notes: null,
  store_number: null, job_site: null, job_id: null, needs_review: false, ...o,
})
const live = (t: string) => 'Truck log live | ' + t

describe('the newest log line on a live shift', () => {
  it('splits the line from the time it was sent', () => {
    expect(doingOf(live('L 22095 to 10654 (1:19 PM)'))).toEqual({ text: 'L 22095 to 10654', at: '13:19' })
    expect(doingOf(live('@ SU-8001 @ 10:15 (10:58 AM)'))).toEqual({ text: '@ SU-8001 @ 10:15', at: '10:58' })
    expect(doingOf(live('L shop to 41812 (08:47)'))).toEqual({ text: 'L shop to 41812', at: '08:47' })
    expect(doingOf(live('Lunch (12:05 AM)'))?.at).toBe('00:05')
  })
  it('is nothing for an imported day or an app clock-in', () => {
    expect(doingOf('Truck log EOD 7:00-17:00 10 | Sites: SU-8001 6.5h')).toBeNull()
    expect(doingOf(null)).toBeNull()
  })
})

describe('where someone is', () => {
  it('uses the job site, then the site in the log, then the shop', () => {
    expect(placeOf(e({ profile_id: 'a', name: 'A', job_site: 'SU-8001', store_number: '8001' }))).toBe('SU-8001')
    expect(placeOf(e({ profile_id: 'a', name: 'A', store_number: '22095' }))).toBe('22095')
    expect(placeOf(e({ profile_id: 'a', name: 'A', notes: live('Crushing filters @ shop (8:08 AM)') }))).toBe('Shop')
    expect(placeOf(e({ profile_id: 'a', name: 'A', notes: live('Lunch run (1:12 PM)') }))).toBe('No site logged')
  })
  it('back at the shop beats the last site they were at', () => {
    expect(placeOf(e({ profile_id: 'a', name: 'A', store_number: '10654', notes: live('@ shop (3:40 PM)') }))).toBe('Shop')
    expect(placeOf(e({ profile_id: 'a', name: 'A', store_number: '10654', notes: live('L 10654 to shop (2:58 PM)') }))).toBe('On the road')
  })
  it('knows a leaving line from an arriving one', () => {
    for (const t of ['L shop to 46623', 'TT20 PTI L shop to lowes', 'Leaving 46623 heading to 22095', 'Now leaving to 10654', 'LT SU-8001', 'L46623 to 22095 10:35', 'DML L SHOP TO SU-8001 loaded for job'])
      expect(isMoving(live(t + ' (9:00 AM)')), t).toBe(true)
    for (const t of ['@ SU-8001', '@ Lowes', 'Now at 22095', 'Arrived at shop', 'Lunch run', '@sheetz fuel stop'])
      expect(isMoving(live(t + ' (9:00 AM)')), t).toBe(false)
  })
})

describe('the board', () => {
  const rows = [
    e({ profile_id: 'glen', name: 'Glen', job_site: 'SU-8001' }),
    e({ profile_id: 'drew', name: 'Drew', job_site: 'SU-8001' }),
    e({ profile_id: 'will', name: 'Will', notes: live('@ shop (7:40 AM)') }),
    e({ profile_id: 'don', name: 'Don', store_number: '17206' }),
    e({ profile_id: 'bc', name: 'Brandon', store_number: '10654', notes: live('L 10654 to shop (2:58 PM)') }),
    e({ profile_id: 'peg', name: 'Peggy', clock_out: '2026-12-08T19:30:00Z', total_minutes: 420 }),
    e({ profile_id: 'old', name: 'Old Shift', clock_in: '2026-12-07T12:00:00Z', clock_out: '2026-12-07T22:00:00Z' }),    // yesterday, closed: not on today's board
    e({ profile_id: 'late', name: 'Late', clock_in: '2026-12-07T23:00:00Z' }),                                          // yesterday, never clocked out: still on it
  ]
  const board = buildBoard(rows.map(r => ({ ...r, dept: 'Construction' as const })), [{ profile_id: 'glen', name: 'Glen' }, { profile_id: 'ray', name: 'Ray' }, { profile_id: 'old', name: 'Old Shift' }], NOW)
  it('groups the people on the clock by place, biggest site first, then the road, the shop and no site', () => {
    expect(board.on.map(d => d.dept)).toEqual(['Construction'])
    expect(board.on[0].places.map(g => [g.place, g.people.map(p => p.name)])).toEqual([['SU-8001', ['Drew', 'Glen']], ['17206', ['Don']], ['On the road', ['Brandon']], ['Shop', ['Will']], ['No site logged', ['Late']]])
  })
  it('lists who clocked out today and who has not been in', () => {
    expect(board.out.map(p => p.name)).toEqual(['Peggy'])
    expect(board.absent.map(p => p.name)).toEqual(['Old Shift', 'Ray'])
  })
  it('shows someone once: back on the clock after clocking out counts as on', () => {
    const b = buildBoard([e({ profile_id: 'x', name: 'X', clock_out: '2026-12-08T16:00:00Z' }), e({ profile_id: 'x', name: 'X', clock_in: '2026-12-08T17:00:00Z' })], [], NOW)
    expect(b.on.flatMap(g => g.people).length).toBe(1)
    expect(b.on.flatMap(g => g.places).flatMap(g => g.people).length).toBe(1)
    expect(b.out.length).toBe(0)
  })

  it('keeps someone with a desk at their office, whatever the log says', () => {
    expect(homeOf('construction_admin')).toBe('Construction Office')
    expect(homeOf('field_tech')).toBeNull()
    expect(placeOf({ job_site: null, store_number: null, notes: 'Truck log live | Helping CLS (9:02 AM)', home: 'Construction Office' })).toBe('Construction Office')
    expect(placeOf({ job_site: null, store_number: '10654', notes: 'Truck log live | L shop to 10654 (9:02 AM)', home: 'Construction Office' })).toBe('Construction Office')
  })

  it('puts the shop crew at the shop when the log names no site, and lets the construction admin open the board', async () => {
    expect(baseOf('shop_employee')).toBe('Shop')
    expect(baseOf('field_tech')).toBeNull()
    expect(placeOf({ job_site: null, store_number: null, notes: 'Truck log live | NN14 cab rust repair (9:06 AM)', base: 'Shop' })).toBe('Shop')
    expect(placeOf({ job_site: null, store_number: '10654', notes: 'Truck log live | @ 10654 (9:06 AM)', base: 'Shop' })).toBe('10654')
    expect(placeOf({ job_site: null, store_number: null, notes: 'Truck log live | L shop to 861 (9:06 AM)', base: 'Shop' })).toBe('On the road')
    const { canSeeClockBoard, isTimeManager } = await import('@/lib/time-clock')
    expect(canSeeClockBoard('construction_admin')).toBe(true)
    expect(isTimeManager('construction_admin')).toBe(false)
    expect(canSeeClockBoard('field_tech')).toBe(false)
  })

  it('splits the board into Construction, Service Department, Maintenance Department, Parts and Office (Trae, 12/11/26)', () => {
    const b = buildBoard([
      e({ profile_id: 'svc2', name: 'Tyler', dept: 'Service', store_number: '40051' }),
      e({ profile_id: 'svc1', name: 'Brian', dept: 'Service', notes: live('@ GB fuel stop (7:58 AM)') }),
      e({ profile_id: 'shop', name: 'Ritchie', dept: 'Maintenance', base: 'Shop' }),
      e({ profile_id: 'off', name: 'Starlynn', dept: 'Office' }),
      e({ profile_id: 'con', name: 'Glen', dept: 'Construction', job_site: 'SU-8001' }),
      e({ profile_id: 'gone', name: 'Kelly', dept: 'Office', clock_out: '2026-12-08T19:00:00Z' }),
      e({ profile_id: 'gone2', name: 'Chevy', dept: 'Construction', clock_out: '2026-12-08T19:00:00Z' }),
    ], [{ profile_id: 'away', name: 'Jason', dept: 'Service' }, { profile_id: 'away2', name: 'Ariel', dept: 'Maintenance' }, { profile_id: 'away3', name: 'Andrew', dept: 'Construction' }], NOW)
    expect(b.on.map(d => [d.dept, d.people.map(p => p.name)])).toEqual([['Construction', ['Glen']], ['Service', ['Brian', 'Tyler']], ['Maintenance', ['Ritchie']], ['Office', ['Starlynn']]])
    expect(b.out.map(p => p.name)).toEqual(['Chevy', 'Kelly'])
    expect(b.absent.map(p => p.name)).toEqual(['Andrew', 'Jason', 'Ariel'])
  })

  it('takes the department from the DQF record, else the login role', () => {
    expect(deptOf('service', 'manager')).toBe('Service')           // Chris Hullihen, Assistant Service Manager
    expect(deptOf('mechanics', 'mechanic')).toBe('Maintenance')
    expect(deptOf('office', 'manager')).toBe('Office')             // Starlynn
    expect(deptOf('management', 'owner')).toBe('Office')
    expect(deptOf('parts', 'parts_manager')).toBe('Parts')
    expect(deptOf('office', 'construction_admin')).toBe('Office')         // Peggy (Trae, 12/11/26)
    expect(deptOf(null, 'construction_admin')).toBe('Office')
    // The employee file decides (Trae, 12/11/26: "it should verify with employee file"); board_dept only when the file has none.
    expect(deptOf('service', 'manager', 'office')).toBe('Service')         // Chris Hullihen, Assistant Service Manager
    expect(deptOf(null, 'owner', 'office')).toBe('Office')
    expect(deptOf(null, 'service_tech', 'maintenance')).toBe('Maintenance')
  })

  it('shows the office staff at the Office, not the Shop', () => {
    const chris = { job_site: null, store_number: null, home: null, base: null, desk: deskOf('manager', 'service'), notes: 'Truck log live | @ shop (8:01 AM)' }
    expect(placeOf(chris)).toBe('Office')
    expect(placeOf({ ...chris, notes: 'Truck log live | L home to shop (8:29 AM)' })).toBe('On the road')
    expect(placeOf({ ...chris, notes: 'Truck log live | @ 40037 (9:10 AM)', store_number: '40037' })).toBe('40037')
    expect(placeOf({ ...chris, notes: null })).toBe('Office')
    expect(deskOf('office_staff', 'office')).toBe('Office')
    expect(deskOf('service_tech', 'service')).toBeNull()
    expect(placeOf({ ...chris, desk: deskOf('service_tech', 'service') })).toBe('Shop')
    expect(deptOf('service', 'manager', 'nonsense')).toBe('Service')
    expect(deptOf(null, 'construction_tech')).toBe('Construction')
    expect(deptOf(null, 'service_tech')).toBe('Service')
    expect(deptOf(null, 'shop_employee')).toBe('Maintenance')
    expect(deptOf(null, 'viewer')).toBe('Office')
    expect(baseOf('mechanic')).toBe('Shop')
  })

  it('reads the shop crew\'s truck numbers and trips out (12/11/26 board)', () => {
    expect(isMoving(live('L12 tie rod ends (8:31 AM)'))).toBe(false)              // truck L12, not leaving
    expect(isMoving(live('L46623 to 22095 (8:31 AM)'))).toBe(true)
    expect(placeOf({ job_site: null, store_number: null, notes: live('L12 tie rod ends (8:31 AM)'), base: 'Shop' })).toBe('Shop')
    expect(placeOf({ job_site: null, store_number: null, notes: live('Arrive Maaco Ariel (8:08 AM)'), base: 'Shop' })).toBe('No site logged')
    expect(placeOf({ job_site: null, store_number: null, notes: live('Arrived at shop (9:08 AM)'), base: 'Shop' })).toBe('Shop')
    expect(placeOf({ job_site: null, store_number: null, notes: live('Arrive shop (9:08 AM)') })).toBe('Shop')
    expect(placeOf({ job_site: null, store_number: null, notes: live('NN14 cab corners and rocker panels install (7:32 AM)'), base: 'Shop' })).toBe('Shop')
  })
})

import { describe, expect, it } from 'vitest'
import { buildNav, flatNav, HR_KEY } from '@/lib/nav-items'
import { canReadCompliance } from '@/lib/compliance'
import { canSeeClockBoard } from '@/lib/time-clock'

/** HR-Employee's own pages for a person (Trae, 12/11/26: non-managers get only On the Clock and Employee Lookup).
 *  The Expenses / All Tickets copies every department lists are left out here; they have their own test below. */
const hrFor = (role: string, complianceGranted = false) => {
  const hr = buildNav({ role, userId: 'u1', complianceGranted }).sidebar.find(i => i.href === HR_KEY)
  return hr ? (hr.children ?? []).filter(c => !c.copy).map(c => c.label) : null
}

describe('HR-Employee menu', () => {
  it('is called HR-Employee', () => {
    expect(buildNav({ role: 'owner', userId: 'u1' }).sidebar.find(i => i.href === HR_KEY)?.label).toBe('HR-Employee')
  })

  it('gives everyone who is not a manager only On the Clock and Employee Lookup', () => {
    for (const role of ['office_staff', 'construction_superintendent', 'parts_manager', 'viewer'])
      expect(hrFor(role), role).toEqual(['On the Clock', 'Employee Lookup'])
  })

  it('keeps the full list for the managers', () => {
    // Peggy, the construction admin: everything (Trae, 12/11/26: "shes an admin").
    expect(hrFor('construction_admin')).toEqual(['DQF & Certs', 'New Hire & Forms', 'Payroll Hours', 'On the Clock', 'Time Entries', 'Employee Lookup'])
    expect(hrFor('owner')).toEqual(['DQF & Certs', 'New Hire & Forms', 'Payroll Hours', 'On the Clock', 'Time Entries', 'Employee Lookup'])
    expect(hrFor('manager')).toEqual(['DQF & Certs', 'New Hire & Forms', 'Payroll Hours', 'On the Clock', 'Time Entries', 'Employee Lookup'])
    expect(hrFor('construction_manager')).toEqual(['DQF & Certs', 'New Hire & Forms', 'On the Clock', 'Time Entries', 'Employee Lookup'])
    expect(hrFor('shop_manager')).toContain('Time Entries')
  })

  it('still shows no HR-Employee to techs, mechanics and shop employees', () => {
    for (const role of ['service_tech', 'construction_tech', 'mechanic', 'shop_employee']) {
      expect(hrFor(role), role).toBeNull()
      expect(canSeeClockBoard(role), role).toBe(false)
    }
  })

  it('closes DQF & Certs to non-managers by role; the access list by name still opens it', () => {
    for (const role of ['office_staff', 'construction_superintendent', 'parts_manager'])
      expect(canReadCompliance({ id: 'u1', role }), role).toBe(false)
    expect(canReadCompliance({ id: 'u1', role: 'construction_admin' })).toBe(true)
    expect(canReadCompliance({ id: 'u1', role: 'manager' })).toBe(true)
    expect(canReadCompliance({ id: 'u1', role: 'office_staff' }, true)).toBe(true)
    expect(hrFor('office_staff', true)).toEqual(['DQF & Certs', 'New Hire & Forms', 'On the Clock', 'Employee Lookup'])
  })
})

describe('Expenses and All Tickets under each department (Trae, 12/11/26)', () => {
  const nav = buildNav({ role: 'owner', userId: 'u1', complianceGranted: true }).sidebar
  const under = (href: string) => (nav.find(i => i.href === href)?.children ?? [])

  it('lists both under Maintenance, Service Dispatch, Construction, Inventory and HR-Employee', () => {
    for (const dept of ['/maintenance', '/service', '/construction', '/inventory', HR_KEY]) {
      const labels = under(dept).map(c => c.label)
      expect(labels, dept).toContain('Expenses')
      expect(labels, dept).toContain('All Tickets')
    }
  })

  it("opens each department's Expenses on its own kind", () => {
    const exp = (dept: string) => under(dept).find(c => c.label === 'Expenses')?.href
    expect(exp('/maintenance')).toBe('/expenses?type=asset')
    expect(exp('/service')).toBe('/expenses?type=store')
    expect(exp('/construction')).toBe('/expenses?type=project')
    expect(exp('/inventory')).toBe('/expenses?type=general')
    expect(exp(HR_KEY)).toBe('/expenses')
  })

  it('keeps the main-list entries and never lists a page twice on the phone', () => {
    expect(nav.some(i => i.href === '/expenses')).toBe(true)
    expect(nav.some(i => i.href === '/service/tickets/log')).toBe(true)
    const flat = flatNav(nav).map(i => i.href)
    expect(flat.filter((h, n) => flat.indexOf(h) !== n)).toEqual([])
  })

  it('moves Truck Parts out of the main list and under Inventory', () => {
    expect(nav.some(i => i.href === '/reports/truck-parts')).toBe(false)
    expect(under('/inventory').map(c => c.label)).toContain('Truck Parts')
  })

  it('gives techs no Expenses copies (they cannot open Expenses)', () => {
    const tech = buildNav({ role: 'service_tech', userId: 'u1' }).sidebar
    expect(tech.flatMap(i => i.children ?? []).some(c => c.label === 'Expenses')).toBe(false)
  })
})

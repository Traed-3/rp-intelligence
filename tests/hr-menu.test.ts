import { describe, expect, it } from 'vitest'
import { buildNav, byNavGroup, flatNav, HR_KEY, navGroup } from '@/lib/nav-items'
import { canReadCompliance } from '@/lib/compliance'
import { canSeeClockBoard } from '@/lib/time-clock'

/** What a person sees under HR-Employee (Trae, 12/11/26: non-managers get only On the Clock and Employee Lookup). */
const hrFor = (role: string, complianceGranted = false) => {
  const hr = buildNav({ role, userId: 'u1', complianceGranted }).sidebar.find(i => i.href === HR_KEY)
  return hr ? (hr.children ?? []).map(c => c.label) : null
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

describe('the departments group (Trae, 12/11/26)', () => {
  const nav = buildNav({ role: 'owner', userId: 'u1', complianceGranted: true }).sidebar
  const ordered = byNavGroup(nav)

  it('is Maintenance, Service Dispatch, Construction, Inventory, HR-Employee, Expenses, All Tickets', () => {
    expect(ordered.filter(i => navGroup(i) === 2).map(i => i.label))
      .toEqual(['Maintenance', 'Service Dispatch', 'Construction', 'Inventory', 'HR-Employee', 'Expenses', 'All Tickets'])
  })

  it('lists Expenses and All Tickets on their own, never under a department', () => {
    expect(nav.flatMap(i => i.children ?? []).some(c => c.label === 'Expenses' || c.label === 'All Tickets')).toBe(false)
  })

  it('moves Truck Parts out of the main list and under Inventory, with Truck Tools (12/14/26), Customer Supplied and Trailers & Equipment (12/17/26) beside it', () => {
    expect(nav.some(i => i.href === '/reports/truck-parts')).toBe(false)
    expect((nav.find(i => i.href === '/inventory')?.children ?? []).map(c => c.label)).toEqual(['Customer Supplied', 'Truck Parts', 'Truck Tools', 'Trailers & Equipment'])
  })

  it('never lists a page twice on the phone', () => {
    const flat = flatNav(nav).map(i => i.href)
    expect(flat.filter((h, n) => flat.indexOf(h) !== n)).toEqual([])
  })
})

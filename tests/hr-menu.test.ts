import { describe, expect, it } from 'vitest'
import { buildNav, HR_KEY } from '@/lib/nav-items'
import { canReadCompliance } from '@/lib/compliance'
import { canSeeClockBoard } from '@/lib/time-clock'

/** What a person sees under Human Resources (Trae, 12/11/26: non-managers get only On the Clock and Employee Lookup). */
const hrFor = (role: string, complianceGranted = false) => {
  const hr = buildNav({ role, userId: 'u1', complianceGranted }).sidebar.find(i => i.href === HR_KEY)
  return hr ? (hr.children ?? []).map(c => c.label) : null
}

describe('Human Resources menu', () => {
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

  it('still shows no Human Resources to techs, mechanics and shop employees', () => {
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

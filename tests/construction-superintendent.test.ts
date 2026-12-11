import { describe, it, expect } from 'vitest'
import { hidesPricing, canUseSettings, roleMayVisit, canAssignPlate, noAccountingOrHr, mayPriceQuoteLine } from '@/lib/role-access'
import { canReadConstruction, canWriteConstruction } from '@/lib/construction'
import { canReadBilling, canWriteBilling } from '@/lib/billing-guard'
import { canAssignRole, canManageUser } from '@/lib/user-admin-rules'
import { canUseArea, canSeeSellPrices, type AssistantWho } from '@/lib/assistant/access'
import { TIME_MANAGER_ROLES } from '@/lib/time-clock'
import { canReadCompliance } from '@/lib/compliance'

// Construction Superintendent (Trae, 11/30/26): everything a construction manager has, except manager access in
// Settings and the money on quotes and invoices. He opens the documents; he never sees a rate, a price or a total.
const role = 'construction_superintendent'
const me = { id: 'u1', role }
const who: AssistantWho = { userId: 'u1', role, blockedModules: [], complianceGranted: false }

describe('Construction Superintendent', () => {
  it('has the whole Construction module, read and write', () => {
    expect(canReadConstruction(me)).toBe(true)
    expect(canWriteConstruction(me)).toBe(true)
    expect(roleMayVisit(role, '/construction/jobs')).toBe(true)
    expect(canAssignPlate(role)).toBe(true)
    expect(TIME_MANAGER_ROLES).toContain(role)
    expect(canReadCompliance(me)).toBe(false)   // not a manager: Human Resources = On the Clock + Employee Lookup (Trae, 12/11/26)
    expect(noAccountingOrHr(role)).toBe(false)
  })

  it('opens quotes and invoices but cannot change them, and never sees pricing', () => {
    expect(canReadBilling(me)).toBe(true)
    expect(canWriteBilling(me)).toBe(false)
    expect(hidesPricing(role)).toBe(true)
    expect(canUseArea(who, 'billing')).toBe(true)
    expect(canSeeSellPrices(who)).toBe(false)
  })

  it('may enter a vendor quote on concrete, equipment and subcontractor lines, and nothing else', () => {
    for (const c of [5, 9, 11]) expect(mayPriceQuoteLine(role, c), `category ${c}`).toBe(true)
    for (const c of [1, 2, 3, 4, 6, 7, 8, 10, 12, null]) expect(mayPriceQuoteLine(role, c), `category ${c}`).toBe(false)
    expect(mayPriceQuoteLine('construction_manager', 7)).toBe(true)
  })

  it('a construction manager is unchanged', () => {
    const cm = { id: 'u2', role: 'construction_manager' }
    expect(hidesPricing(cm.role)).toBe(false)
    expect(canWriteBilling(cm)).toBe(true)
    expect(canSeeSellPrices({ ...who, role: cm.role })).toBe(true)
  })

  it('gets his own Settings pages but no manager access', () => {
    expect(canUseSettings(role)).toBe(true)          // Personalize and Alerts
    expect(canManageUser(role, 'construction_tech')).toBe(false)
    expect(canAssignRole(role, 'viewer')).toBe(false)
  })
})

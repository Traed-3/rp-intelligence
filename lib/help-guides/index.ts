import type { WrittenGuide } from './types'
import { guide as gettingAround } from './getting-around'
import { guide as myDispatch } from './my-dispatch'
import { guide as formsSurveys } from './forms-surveys'
import { guide as formsSafety } from './forms-safety'
import { guide as submitReceipt } from './submit-receipt'
import { guide as serviceTicketsPhone } from './service-tickets-phone'
import { guide as shopTimeClock } from './shop-time-clock'
import { guide as training } from './training'
import { guide as constructionTools } from './construction-tools'
import { guide as quotesInvoices } from './quotes-invoices'
import { guide as serviceDispatch } from './service-dispatch'
import { guide as maintenanceFleet } from './maintenance-fleet'
import { guide as inventory } from './inventory'
import { guide as expensesOffice } from './expenses-office'
import { guide as timePayroll } from './time-payroll'
import { guide as dqfCerts } from './dqf-certs'
import { guide as settingsAdmin } from './settings-admin'

// Every written guide in Technical Help, in the order they are listed on /help.
export const WRITTEN_GUIDES: WrittenGuide[] = [
  gettingAround, myDispatch, formsSurveys, formsSafety, submitReceipt, serviceTicketsPhone, shopTimeClock, training, constructionTools, quotesInvoices, serviceDispatch, maintenanceFleet, inventory, expensesOffice, timePayroll, dqfCerts, settingsAdmin,
]

export const writtenGuideBySlug = (slug: string) => WRITTEN_GUIDES.find(g => g.slug === slug)

// Blank forms and new-hire packets, handed to the person as a Print / Open button under the answer.
// The files are the ones on DQF & Certs → New Hire & Forms (lib/compliance-forms.ts); the button opens the same
// address that page uses (/api/compliance/forms/<slug>), which checks DQF access again on its own.

import { COMPANY_PACKET_SLUG, DQF_FORMS, FORM_GROUPS, PACKET_EXPERIENCED_SLUG, PACKET_FIRST_TIME_SLUG, TRUCK_LOG_GUIDE_SLUG, formBySlug, type DqfForm } from '@/lib/compliance-forms'
import { type ToolDef, out, str } from '../types'

export const formHref = (slug: string) => `/api/compliance/forms/${slug}`

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w.length > 1)

/** The forms a few typed words point at: an exact slug, else every form whose title has all the words. */
export function matchForms(raw: string): DqfForm[] {
  const t = raw.trim().toLowerCase()
  if (!t) return []
  const exact = formBySlug(t.replace(/\s+/g, '-'))
  if (exact) return [exact]
  const ws = words(t)
  if (!ws.length) return []
  return DQF_FORMS.filter(f => { const hay = `${f.slug} ${f.title}`.toLowerCase(); return ws.every(w => hay.includes(w)) })
}

const line = (f: DqfForm) => ({ form: f.slug, title: f.title, pages: f.pages, group: FORM_GROUPS.find(g => g.value === f.group)?.label ?? f.group })

export const formTools: ToolDef[] = [
  {
    name: 'get_form', area: 'compliance',
    description: `Put a Print button under your answer for a blank RP form or a new-hire driver packet (the files on DQF & Certs → New Hire & Forms). Use when the person asks to print, open, get or pull up a form or packet. Up to 4 forms at once.
NEW-HIRE DRIVER PACKET: there are two. "${PACKET_EXPERIENCED_SLUG}" is for someone who drove a truck over 10,001 lbs for another company in the last 3 years and has a DOT medical card; "${PACKET_FIRST_TIME_SLUG}" is for a first-time driver with no DOT card yet. If the person did not say which kind of driver, ask that one question first. COMPANY NEW HIRE PACKET: "${COMPANY_PACKET_SLUG}" is the packet EVERY new hire gets, driver or not (welcome sheet, employee handbook, drug testing policy, direct deposit form, W-4, Virginia VA-4, Form I-9, DOT physical guide, field procedures, truck log guide; 24 pages). Its pieces can be printed alone: "employee-handbook", "drug-testing-policy", "direct-deposit", "w4", "va4", "i9", "dot-physical-guide", "field-procedures", "${TRUCK_LOG_GUIDE_SLUG}". "New hire packet" with no word about a driver = the company packet; if the new hire will drive a company truck, offer the matching driver packet as well.
Call with no form to list every form.`,
    input_schema: { type: 'object', properties: { forms: { type: 'array', items: { type: 'string' }, description: 'Form names from the list (e.g. "road-test"), or a few words of the title.' } } },
    async run(input, ctx) {
      const asked = (Array.isArray(input.forms) ? input.forms : input.forms ? [input.forms] : []).map(f => str(f, 80)).filter(Boolean).slice(0, 4)
      if (!asked.length) return out({ forms: DQF_FORMS.map(line), page: '/compliance/forms' })
      const ready: ReturnType<typeof line>[] = [], unclear: { asked: string; could_be: ReturnType<typeof line>[] }[] = []
      for (const a of asked) {
        const hits = matchForms(a)
        if (hits.length !== 1) { unclear.push({ asked: a, could_be: (hits.length ? hits : DQF_FORMS).slice(0, 8).map(line) }); continue }
        const f = hits[0]
        if (!ctx.cards.some(c => c.kind === 'open' && c.href === formHref(f.slug)))
          ctx.cards.push({ kind: 'open', label: f.title, href: formHref(f.slug), print: true, note: `${f.pages} page${f.pages === 1 ? '' : 's'}` })
        ready.push(line(f))
      }
      return out({
        ready, ...(unclear.length ? { unclear } : {}),
        tell: ready.length ? 'A Print button for each ready form is now under your answer. Tell the person to press Print (it brings up the print window) or Open. Nothing has been printed yet.' : 'Nothing is ready. Ask which form they mean.',
        page: '/compliance/forms',
      })
    },
  },
]

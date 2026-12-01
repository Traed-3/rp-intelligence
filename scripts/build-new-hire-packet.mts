// Builds the COMPANY new-hire packet (every new hire, driver or not) and its single pieces in docs/dqf-forms:
//   company-new-hire-packet.pdf   welcome + start here, handbook, drug testing policy, direct deposit, W-4, DOT physical,
//                                 VA-4, I-9 (pages 1-2), DOT physical, field procedures, truck log guide
//   employee-handbook.pdf, drug-testing-policy.pdf, direct-deposit.pdf, dot-physical-guide.pdf, field-procedures.pdf, w4.pdf, va4.pdf, i9.pdf (all 4 pages)
// The wording lives in docs/dqf-forms/src/new-hire/*.html (shared look: packet.css). The W-4 is the IRS's own file
// (src/new-hire/irs-fw4.pdf; replace it each January from https://www.irs.gov/pub/irs-pdf/fw4.pdf). The VA-4 is Virginia Tax's file
// (src/new-hire/va-4.pdf, from tax.virginia.gov) and the I-9 is USCIS's (src/new-hire/uscis-i-9.pdf, from uscis.gov/i-9; this
// edition expires 05/31/2027, so replace it when USCIS posts the next one). The truck log guide is
// docs/dqf-forms/truck-log-guide.pdf, so rebuild this after that guide changes.
//   npx tsx scripts/build-new-hire-packet.mts
//   node --env-file=.env.local scripts/upload-dqf-forms.mjs
// Needs Google Chrome on the Mac (it turns each section into a PDF).
import { PDFDocument } from 'pdf-lib'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'dqf-forms')
const src = join(dir, 'src', 'new-hire')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/** html = a section printed with Chrome; pdf = a finished file used as it is. `out` = also saved on its own under that name.
 *  `first` = only that many leading pages go in the packet (the file saved on its own stays whole). */
type Part = { html?: string; pdf?: string; out?: string; title: string; first?: number }
const PARTS: Part[] = [
  { html: '01-welcome.html', title: 'Welcome and Start Here' },
  { html: '02-handbook.html', out: 'employee-handbook', title: 'Employee Handbook' },
  { html: '03-drug-policy.html', out: 'drug-testing-policy', title: 'Workplace Drug Testing Policy' },
  { html: '04-direct-deposit.html', out: 'direct-deposit', title: 'Direct Deposit Authorization' },
  { pdf: join(src, 'irs-fw4.pdf'), out: 'w4', title: 'Form W-4' },
  { pdf: join(src, 'va-4.pdf'), out: 'va4', title: 'Form VA-4' },
  { pdf: join(src, 'uscis-i-9.pdf'), out: 'i9', title: 'Form I-9', first: 2 },
  { html: '05-dot-physical.html', out: 'dot-physical-guide', title: 'Your DOT Physical' },
  { html: '06-field-procedures.html', out: 'field-procedures', title: 'Field Procedures' },
  { pdf: join(dir, 'truck-log-guide.pdf'), title: 'Truck Log: Clocking In and Out' },
]

const tmp = mkdtempSync(join(tmpdir(), 'new-hire-packet-'))
try {
  const packet = await PDFDocument.create()
  packet.setTitle('Rappahannock Petroleum LLC - New Hire Packet')
  packet.setAuthor('Rappahannock Petroleum, LLC')
  for (const p of PARTS) {
    let bytes: Uint8Array
    if (p.html) {
      const sheet = join(tmp, p.html.replace(/\.html$/, '.pdf'))
      execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${sheet}`, `file://${join(src, p.html)}`], { stdio: 'ignore' })
      bytes = readFileSync(sheet)
    } else {
      bytes = readFileSync(p.pdf!)
    }
    const one = await PDFDocument.load(bytes)
    for (const pg of await packet.copyPages(one, one.getPageIndices().slice(0, p.first))) packet.addPage(pg)
    if (p.out) {
      one.setTitle(`Rappahannock Petroleum LLC - ${p.title}`)
      if (p.html) one.setAuthor('Rappahannock Petroleum, LLC')
      writeFileSync(join(dir, `${p.out}.pdf`), p.html ? await one.save() : bytes)
    }
    console.log(`${String(one.getPageCount()).padStart(3)} pages  ${p.title}${p.out ? `  -> ${p.out}.pdf` : ''}`)
  }
  writeFileSync(join(dir, 'company-new-hire-packet.pdf'), await packet.save())
  console.log(`${String(packet.getPageCount()).padStart(3)} pages  company-new-hire-packet.pdf`)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

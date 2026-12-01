// Builds the two new-hire driver file packets in docs/dqf-forms:
//   new-hire-packet-experienced.pdf   driver who has driven for a DOT-regulated employer and holds a DOT medical card
//   new-hire-packet-first-time.pdf    driver who has never driven a truck over 10,001 lbs for work (no DOT card yet)
// Each = a 2-page instruction sheet (written here) + the blank forms that driver needs, in the order they are filled out.
// The forms are the same PDFs the Forms page hands out one at a time, so re-run this after replacing any of them:
//   npx tsx scripts/build-dqf-packets.mts
//   node --env-file=.env.local scripts/upload-dqf-forms.mjs
// Needs Google Chrome on the Mac (it turns the instruction sheet into a PDF).
import { PDFDocument } from 'pdf-lib'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderNoPriorDotNote } from '../lib/compliance-note-pdf'

const REV = '12/01/2026'
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'dqf-forms')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const logo = `data:image/png;base64,${readFileSync(join(dir, 'src', 'rp-logo.png')).toString('base64')}`

type Row = { form: string; pages: string; who: string; due: string }
type Block = { title: string; who: string; items: string[] }
type Packet = {
  slug: string
  title: string
  forWhom: string
  wrong: string
  rows: Row[]
  collect: string[]
  blocks: Block[]
  /** form slugs in packet order; 'NOTE' = the blank "no previous DOT employer" note */
  forms: string[]
}

const NO_BLANKS = [
  '<b>Every line and every box gets an answer.</b> A form with an empty line is an incomplete form, and an incomplete form counts as a missing form in a DOT audit.',
  '<b>Nothing to report? Say so in writing.</b> Write <b>NONE</b> (accidents, tickets, other licenses), <b>0</b> (hours, miles) or <b>N/A</b> (the question does not apply). A zero is an answer. A blank is not.',
  '<b>Sign and date every signature line</b>, in ink, with the full date (month / day / year).',
  '<b>Use real information.</b> Print clearly. If a mistake is made, draw one line through it and initial it. No white-out.',
]

const APPLICATION_COMMON = (experienced: boolean): string[] => [
  '<b>Section A:</b> every box, including date of birth and Social Security number.',
  '<b>Section B:</b> every address for the last 3 years with from / to dates. Same address the whole time = one line.',
  '<b>Section C:</b> license state, number, class and expiration date. No endorsements or restrictions = write <b>NONE</b> in those boxes.',
  experienced
    ? '<b>Section D:</b> check each kind of truck driven and give the years and rough miles. Answer the DUI question (No or Yes).'
    : '<b>Section D:</b> has never driven a truck for work = on the “Other” line write <b>Car / pickup only</b> with the years driven, and <b>0</b> for the truck lines. Answer the DUI question (No or Yes).',
  '<b>Sections E and F</b> (accidents, tickets): none in 3 years = write <b>NONE</b> on line 1 of each. Do not leave them empty.',
  '<b>Section G:</b> check No or Yes. <b>Section H:</b> check a box on every question.'
    + (experienced ? ' DOT medical card = <b>Yes</b>, with the expiration date printed on the card.' : ' DOT medical card = <b>No</b> (the driver gets one before driving, see below).'),
  '<b>Section I:</b> every employer for the last 3 years with <b>no gaps</b>. Time out of work, in school or self-employed gets its own line. Answer both Y / N boxes for every employer.'
    + (experienced ? ' Drove a truck over 10,001 lbs for that employer = the first box is <b>Y</b>.' : ' Never drove a truck over 10,001 lbs for that employer = both boxes are <b>N</b>.'),
  '<b>Section K:</b> signature and date. An unsigned application cannot be accepted. The “office use” box at the bottom is for the office.',
]

const ON_DUTY = (experienced: boolean): string[] => [
  '<b>Section A:</b> name, license number, state, first day of work.',
  '<b>Section C:</b> a date and a number of hours for <b>each of the 7 days</b> before the first day at RP. Count paid work at <b>any</b> job, driving or not. A day not worked = <b>0</b>. Seven zeros is fine. Blank boxes are not. Fill in the TOTAL.',
  'Last relieved from duty: the date, time and employer of the last shift worked anywhere. Has not worked recently = the last day worked, or <b>N/A - not employed</b>.',
  experienced
    ? '<b>Section D:</b> check one box on each of the two questions.'
    : '<b>Section D:</b> check <b>“I was not driving a commercial motor vehicle in the past 30 days”</b>, and <b>No</b> on the second question.',
  '<b>Section E:</b> sign, print name, date. Section F is for the office.',
]

const MVR: string[] = [
  'Use the page for the state that issued the license (Virginia or West Virginia) and throw the other page away. A license from any other state: the office orders the record from that state’s DMV.',
  '<b>Section A:</b> every box. <b>Section B:</b> check <b>Hire inquiry</b> and write the hire date. <b>Section C:</b> sign, print name, date.',
  'Held a license in another state in the last 3 years = one request for each state.',
  'Office: send it within 30 days of the hire date and fill in Section E.',
]

const ROAD_TEST = (experienced: boolean): string[] => [
  ...(experienced ? ['<b>Skip the test only if</b> the driver hands in a copy of a road test certificate from another carrier dated within the last 3 years. That copy goes in the file in place of this form. No certificate = give the test.'] : []),
  'Give the test in the kind of truck the driver will be assigned. The examiner cannot be the driver being tested.',
  '<b>Rate every line</b> S, NI, U or N/A. No trailer on the assigned truck = mark <b>N/A</b> down the whole coupling section (Section C). No line is left unmarked.',
  'Page 3: mark PASSED or FAILED, examiner signs and dates. Page 4: fill in and sign the certificate, and give the driver a copy.',
]

const REGISTRY = [
  'Look the examiner up at <b>nationalregistry.fmcsa.dot.gov</b> by the National Registry number printed on the card.',
  'Fill in every box, answer all five Yes / No lines, check a result box, sign and date. Staple it to the copy of the card.',
  'Write the expiration date exactly as printed on the card. Do not work it out.',
]

const PACKETS: Packet[] = [
  {
    slug: 'new-hire-packet-experienced',
    title: 'Driver who has driven before and has a DOT card',
    forWhom: 'Use this packet for a new hire who <b>drove a truck over 10,001 lbs for another company in the last 3 years</b> and already holds a <b>current DOT medical card</b>.',
    wrong: 'Has never driven a truck for work, or has no DOT card? Use the <b>First-time driver</b> packet instead. Last DOT driving job was more than 3 years ago? Use this packet, but swap form 4 for the “No Previous DOT Employer” note (DQF &amp; Certs &rarr; Forms).',
    rows: [
      { form: 'Driver’s Application for Employment', pages: '3', who: 'Driver', due: 'Before the first day' },
      { form: 'Statement of On-Duty Hours (last 7 days)', pages: '1', who: 'Driver', due: 'Before driving' },
      { form: 'Driving Record Request (Virginia <i>or</i> West Virginia)', pages: '1 + 1', who: 'Driver signs, office sends', due: 'Sent within 30 days of hire' },
      { form: 'Safety Performance History (previous DOT employers)', pages: '3', who: 'Driver signs page 1, office does the rest', due: 'Sent within 30 days of hire' },
      { form: 'Road Test Form and Certificate', pages: '4', who: 'Office (examiner)', due: 'Before driving' },
      { form: 'National Registry Verification (for the DOT card)', pages: '1', who: 'Office', due: 'Before driving' },
    ],
    collect: [
      '<b>DOT medical card</b>: copy both sides. Check the expiration date has not passed. An expired card = no driving a truck over 10,001 lbs until it is renewed.',
      '<b>Driver’s license</b>: copy front and back.',
      '<b>Road test certificate</b> from the last carrier, if the driver has one dated within the last 3 years.',
    ],
    blocks: [
      { title: '1. Driver’s Application for Employment', who: 'Driver', items: APPLICATION_COMMON(true) },
      { title: '2. Statement of On-Duty Hours', who: 'Driver', items: ON_DUTY(true) },
      { title: '3. Driving Record Request', who: 'Driver signs, office sends', items: MVR },
      { title: '4. Safety Performance History', who: 'Driver + office', items: [
        '<b>Page 1 (driver):</b> fill in the top line and sign <b>twice</b>: once under the authorization (Part 1) and once under the notice of rights (Part 2).',
        '<b>Page 2 (office):</b> one copy for each employer marked <b>Y</b> on the application, sent with a copy of page 1 within 30 days of the hire date.',
        '<b>Page 3 (office):</b> write down every attempt. If an employer never answers, this page is the proof that RP asked.',
      ] },
      { title: '5. Road Test', who: 'Office', items: ROAD_TEST(true) },
      { title: '6. DOT card and National Registry Verification', who: 'Office', items: ['The driver already has a card: copy it and check the date.', ...REGISTRY] },
    ],
    forms: ['application', 'on-duty-statement', 'mvr-request-va', 'mvr-request-wv', 'safety-history', 'road-test', 'registry-verification'],
  },
  {
    slug: 'new-hire-packet-first-time',
    title: 'First-time driver (no DOT card yet)',
    forWhom: 'Use this packet for a new hire who has <b>never driven a truck over 10,001 lbs for work</b> and does <b>not</b> have a DOT medical card yet.',
    wrong: 'Drove a truck for another company in the last 3 years, or already has a DOT card? Use the <b>Driver who has driven before</b> packet instead.',
    rows: [
      { form: 'Driver’s Application for Employment', pages: '3', who: 'Driver', due: 'Before the first day' },
      { form: 'Statement of On-Duty Hours (last 7 days)', pages: '1', who: 'Driver', due: 'Before driving' },
      { form: 'Driving Record Request (Virginia <i>or</i> West Virginia)', pages: '1 + 1', who: 'Driver signs, office sends', due: 'Sent within 30 days of hire' },
      { form: 'No Previous DOT Employer &ndash; Note to File', pages: '1', who: 'Office signs, driver signs', due: 'Within 30 days of hire' },
      { form: 'Road Test Form and Certificate', pages: '4', who: 'Office (examiner)', due: 'Before driving' },
      { form: 'National Registry Verification (for the DOT card)', pages: '1', who: 'Office', due: 'Before driving' },
    ],
    collect: [
      '<b>DOT physical</b>: send the driver for a DOT physical at a clinic listed on the FMCSA National Registry. The driver <b>may not drive a truck over 10,001 lbs</b> until a copy of the card (both sides) is in the file.',
      '<b>Driver’s license</b>: copy front and back.',
    ],
    blocks: [
      { title: '1. Driver’s Application for Employment', who: 'Driver', items: APPLICATION_COMMON(false) },
      { title: '2. Statement of On-Duty Hours', who: 'Driver', items: ON_DUTY(false) },
      { title: '3. Driving Record Request', who: 'Driver signs, office sends', items: MVR },
      { title: '4. No Previous DOT Employer – Note to File', who: 'Office + driver', items: [
        'This one page takes the place of the 3-page Safety Performance History. It is only right when the application (Section I) shows <b>no</b> truck-driving job for a DOT-regulated employer in the last 3 years.',
        'Fill in Section A, check the box in Section B, office signs and dates Section C, driver signs and dates Section D.',
        'In RP Intelligence, tick <b>“No previous DOT employer”</b> on the driver’s file and the note prints already filled in.',
      ] },
      { title: '5. Road Test', who: 'Office', items: ROAD_TEST(false) },
      { title: '6. DOT card and National Registry Verification', who: 'Office', items: ['Do this when the driver comes back from the physical with the card.', ...REGISTRY] },
    ],
    forms: ['application', 'on-duty-statement', 'mvr-request-va', 'mvr-request-wv', 'NOTE', 'road-test', 'registry-verification'],
  },
]

const css = `
@page { size: letter; margin: 0.45in 0.55in; }
* { box-sizing: border-box; }
body { font-family: Helvetica, Arial, sans-serif; color:#222; font-size:9.6pt; line-height:1.32; margin:0; }
.hdr { display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid #12355b; padding-bottom:7px; }
.hdr img { height:48px; width:auto; }
.hdr .t { text-align:right; } .hdr h1 { margin:0; font-size:16pt; color:#12355b; } .hdr .s { font-size:10.5pt; color:#333; font-weight:bold; margin-top:2px; }
.intro { background:#eef3f9; border-left:4px solid #12355b; padding:7px 11px; margin:10px 0 0; }
.intro .w { font-size:8.8pt; color:#555; margin-top:4px; }
h2 { background:#12355b; color:#fff; font-size:10.5pt; padding:4px 9px; margin:11px 0 0; }
.rule { border:1.5px solid #b00000; background:#fdf1f1; padding:7px 11px 7px; margin-top:11px; }
.rule .h { color:#b00000; font-weight:bold; font-size:11.5pt; margin-bottom:3px; }
ul { margin:3px 0 0 15px; padding:0; } li { margin-bottom:2.5px; }
table { width:100%; border-collapse:collapse; table-layout:fixed; }
th { text-align:left; font-size:8.3pt; color:#12355b; border-bottom:1.5px solid #12355b; padding:4px 6px; }
td { border-bottom:1px solid #d6dbe3; padding:4px 6px; vertical-align:top; }
td.n { font-weight:bold; color:#12355b; } td.s { color:#444; font-size:9pt; }
.blk { break-inside:avoid; margin-top:8px; }
.blk .bh { display:flex; justify-content:space-between; align-items:baseline; border-bottom:1.5px solid #12355b; padding-bottom:2px; }
.blk .bh b { color:#12355b; font-size:10.4pt; } .blk .bh span { font-size:8.3pt; color:#555; }
.blk ul { margin-top:4px; } .blk li { font-size:9.2pt; }
.done { background:#eef3f9; border-left:4px solid #12355b; padding:6px 11px; margin-top:10px; font-size:9.2pt; break-inside:avoid; }
.foot { margin-top:9px; font-size:7.8pt; color:#777; border-top:1px solid #ccc; padding-top:4px; display:flex; justify-content:space-between; }
.pb { break-before:page; }
`

function sheetHtml(p: Packet): string {
  const head = (sub: string) => `<div class="hdr"><img src="${logo}"><div class="t"><h1>New-Hire Driver File Packet</h1><div class="s">${sub}</div></div></div>`
  const foot = (n: number) => `<div class="foot"><span>Rappahannock Petroleum, LLC &nbsp;|&nbsp; 225 Ritter Rd, Winchester, VA 22602 &nbsp;|&nbsp; (540) 869-5033 &nbsp;|&nbsp; USDOT 1489267</span><span>Page ${n} of 2 &nbsp;|&nbsp; Rev. ${REV}</span></div>`
  return `<!doctype html><html><head><meta charset="utf-8"><title>New-Hire Driver File Packet</title><style>${css}</style></head><body>
${head(p.title)}
<div class="intro">${p.forWhom}<div class="w">${p.wrong}</div></div>
<div class="rule"><div class="h">The one rule: NO BLANKS</div><ul>${NO_BLANKS.map(x => `<li>${x}</li>`).join('')}</ul></div>
<h2>What is in this packet (in this order)</h2>
<table><colgroup><col style="width:22px"><col><col style="width:50px"><col style="width:150px"><col style="width:128px"></colgroup>
<tr><th>#</th><th>Form</th><th>Pages</th><th>Who fills it out</th><th>When</th></tr>
${p.rows.map((r, i) => `<tr><td class="n">${i + 1}</td><td><b>${r.form}</b></td><td class="s">${r.pages}</td><td class="s">${r.who}</td><td class="s">${r.due}</td></tr>`).join('')}
</table>
<h2>Also collect from the driver</h2>
<ul style="margin-top:6px">${p.collect.map(x => `<li>${x}</li>`).join('')}</ul>
<div class="done"><b>Before the driver takes a truck out:</b> application signed, on-duty hours statement signed, road test passed (or the earlier certificate in the file), current DOT card copied and the National Registry check done. The driving record${p.forms.includes('NOTE') ? ' and the previous-employer note' : ' and the previous-employer requests'} have 30 days from the hire date.</div>
<div class="done"><b>When a form is done:</b> scan it and add it to the driver’s file in RP Intelligence (DQF &amp; Certs &rarr; the driver &rarr; the matching item). The paper goes in the driver’s folder.</div>
${foot(1)}
<div class="pb"></div>
${head('What has to be filled in, form by form')}
${p.blocks.map(b => `<div class="blk"><div class="bh"><b>${b.title}</b><span>Filled out by: ${b.who}</span></div><ul>${b.items.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}
${foot(2)}
</body></html>`
}

const tmp = mkdtempSync(join(tmpdir(), 'dqf-packets-'))
try {
  for (const p of PACKETS) {
    const html = join(tmp, `${p.slug}.html`), sheet = join(tmp, `${p.slug}-sheet.pdf`)
    writeFileSync(html, sheetHtml(p))
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${sheet}`, `file://${html}`], { stdio: 'ignore' })
    const out = await PDFDocument.create()
    out.setTitle(`RP DOT - New-Hire Driver File Packet - ${p.title}`)
    out.setAuthor('Rappahannock Petroleum, LLC')
    const add = async (bytes: Uint8Array | Buffer) => {
      const src = await PDFDocument.load(bytes)
      for (const pg of await out.copyPages(src, src.getPageIndices())) out.addPage(pg)
      return src.getPageCount()
    }
    const sheetPages = await add(readFileSync(sheet))
    if (sheetPages !== 2) throw new Error(`${p.slug}: the instruction sheet came out ${sheetPages} pages, it must be 2 (trim the wording)`)
    for (const f of p.forms) await add(f === 'NOTE' ? await renderNoPriorDotNote(null) : readFileSync(join(dir, `${f}.pdf`)))
    writeFileSync(join(dir, `${p.slug}.pdf`), await out.save())
    console.log(`${p.slug}.pdf  ${out.getPageCount()} pages`)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

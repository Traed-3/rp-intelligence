#!/usr/bin/env node
/**
 * PUBLIC DEMO ONLY (demo.rpintelligence.app). Runs inside the demo build, after the tests and before `next build`.
 *
 * The app's code has the real company's name, address, phone, mailboxes and some people's names typed into it
 * (PDF letterheads, email footers, placeholders, the JSA library, the assistant's instructions). This rewrites
 * those in the BUILD COPY of the source to the fictional demo company, so a feature added to the main app later
 * is covered without anyone editing it for the demo. Nothing is committed: it only changes the files Vercel
 * checked out for this one build.
 *
 * After rewriting it searches again for the words in MUST_BE_GONE. If one is still there the build FAILS and the
 * demo keeps serving the previous version, so a real name can never go live by accident.
 *
 * It refuses to run unless NEXT_PUBLIC_DEMO_MODE=1 (or --check / --force for a local look).
 *   node scripts/demo-scrub.mjs --check    report what would change, write nothing
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')
if (process.env.NEXT_PUBLIC_DEMO_MODE !== '1' && !check && !process.argv.includes('--force')) {
  console.log('demo-scrub: not the demo (NEXT_PUBLIC_DEMO_MODE is not 1). Nothing to do.')
  process.exit(0)
}

const DIRS = ['app', 'components', 'lib', 'proxy.ts', 'public/sw.js']
const EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.css'])
const SKIP = new Set(['lib/demo.ts']) // holds the demo's own allow-listed values

const DEMO_CO = 'Summit Petroleum Services'
const fakeEmail = local => `user${createHash('sha1').update(local.toLowerCase()).digest('hex').slice(0, 5)}@demo.rpintelligence.app`

// Real people named in the code -> the demo's fictional staff. Add a line when a new name is typed into the app.
const PEOPLE = [
  ['Starsky Dodson', 'Casey Whitfield'], ['Shannon Dodson', 'Taylor Brooks'], ['Trae Dodson', 'Alex Morgan'], ['Fred Dodson', 'Sam Patel'],
  ['Tony Baker', 'Safety Department'], ['Ernie Lewis', 'Casey Whitfield'], ['Peggy Wilmoth', 'Jamie Ortiz'],
  ['Ritchie Yatsko', 'Cody Novak'], ['Austin Renner', 'Pat Delgado'], ['Ariel Kerner', 'Avery Kim'], ['William Longo', 'Logan Hayes'],
  ['Chevy Swartz', 'Blake Harper'], ['Christine Baker', 'Sam Patel'], ['Dave Smith', 'Jordan Reyes'], ['Chris Hullihen', 'Jordan Reyes'],
  ['Starlynn Dodson', 'Taylor Brooks'],
  ['Starsky', 'Casey'], ['Shannon', 'Taylor'], ['Peggy', 'Jamie'], ['Ernie', 'Casey'], ['Starlynn', 'Taylor'],
  ['Dodson', 'Morgan'], ['Wilmoth', 'Ortiz'], ['Hullihen', 'Reyes'], ['Yatsko', 'Novak'],
]

const RULES = [
  [/RAPPAHANNOCK PETROLEUM(,? ?(SERVICES|LLC\.?))?/g, 'SUMMIT PETROLEUM SERVICES (DEMO)'],
  [/Rappahannock Petroleum(,? ?(Services|LLC\.?))?/g, DEMO_CO],
  [/RAPPAHANNOCK/g, 'SUMMIT'], [/Rappahannock/g, 'Summit'], [/rappahannock/g, 'summit'],
  [/225 Ritter (Road|Rd\.?)/gi, '100 Demo Way'], [/Ritter (Road|Rd\.?)/gi, 'Demo Way'],
  [/Winchester/g, 'Maple Hill'], [/WINCHESTER/g, 'MAPLE HILL'], [/\b22602\b/g, '22000'],
  [/\(?540\)?[ -]869-5033/g, '(555) 010-1000'], [/\(?540\)?[ -]869-5406/g, '(555) 010-1001'],
  // real customers and what they are charged -> the demo's fictional customers and its one sample rate card
  [/7-Eleven \$78\.50 · Global \$82\.50 · Sunoco \$80 · Independent \$95/g, 'Labor, trip and markup rates by customer'],
  [/\{ labor: [\d.]+, trip: [\d.]+ \}/g, '{ labor: 115, trip: 95 }'],
  [/(brand: '[^']+',\s*rate: )[\d.]+/g, '$1115'],
  [/7-Eleven/g, 'QuickStop'], [/7-ELEVEN/g, 'QUICKSTOP'], [/7-eleven/g, 'quickstop'],
  [/\bWawa\b/g, 'Valley'], [/\bWAWA\b/g, 'VALLEY'], [/\bSunoco\b/g, 'Hilltop'], [/\bSUNOCO\b/g, 'HILLTOP'],
  // any real mailbox typed into the code (Gmail, Proton, mail.com) -> a made-up demo address, the same one every time
  [/\b([A-Za-z0-9][A-Za-z0-9._+-]*)@(gmail\.com|proton\.me|protonmail\.com|mail\.com|icloud\.com)\b/g, (_m, local) => fakeEmail(local)],
  ...PEOPLE.map(([real, demo]) => [new RegExp(real.replace(/ /g, '\\s+'), 'g'), demo]),
  [/\bTrae\b/g, 'Alex'],
  // lower-case leftovers (mailbox name fragments used in matching code)
  [/dodson/g, 'morgan'], [/wilmoth/g, 'ortiz'], [/yatsko/g, 'novak'], [/starsky/g, 'casey'],
]

// Checked (ignoring upper/lower case) after the rewrite. Anything left fails the build.
const MUST_BE_GONE = /rappahannock|ritter r(oa)?d|869-5033|869-5406|starsky|dodson|proton\.me|[a-z0-9]\.rp@gmail\.com|tony baker|wilmoth|yatsko/i

// Same, but exact capitals only: lower-case 'wawa' / 'sunoco' live on in code that reads incoming paperwork.
const MUST_BE_GONE_EXACT = /7-Eleven|\bWawa\b|\bSunoco\b|78\.50|labor: 78\b/

function* walk(p) {
  const full = join(ROOT, p)
  let st
  try { st = statSync(full) } catch { return }
  if (st.isFile()) { if (EXTS.has(extname(p)) && !SKIP.has(p)) yield p; return }
  for (const name of readdirSync(full)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    yield* walk(join(p, name))
  }
}

let changed = 0, hits = 0
const left = []
for (const dir of DIRS) for (const file of walk(dir)) {
  const before = readFileSync(join(ROOT, file), 'utf8')
  let after = before
  for (const [re, to] of RULES) after = after.replace(re, to)
  if (after !== before) {
    changed++
    hits += before.split('\n').filter((l, i) => l !== after.split('\n')[i]).length
    if (!check) writeFileSync(join(ROOT, file), after)
  }
  after.split('\n').forEach((line, i) => { if (MUST_BE_GONE.test(line) || MUST_BE_GONE_EXACT.test(line)) left.push(`${file}:${i + 1}: ${line.trim().slice(0, 140)}`) })
}

console.log(`demo-scrub: ${check ? 'would rewrite' : 'rewrote'} about ${hits} line(s) in ${changed} file(s).`)
if (left.length) {
  console.error(`demo-scrub: STOP. ${left.length} line(s) still carry a real name or company detail:`)
  for (const l of left.slice(0, 40)) console.error('  ' + l)
  console.error('Add a rule for it in scripts/demo-scrub.mjs (PEOPLE or RULES). The demo stays on its previous version until then.')
  process.exit(1)
}

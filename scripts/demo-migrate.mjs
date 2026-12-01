#!/usr/bin/env node
/**
 * PUBLIC DEMO ONLY (demo.rpintelligence.app). Runs at the start of every demo deploy.
 *
 * Brings the demo database up to the code being deployed:
 *   1. applies any file in supabase/migrations/ the demo database has not seen yet
 *   2. re-applies supabase/demo/demo_seed.sql and demo_lockdown.sql when they changed
 *   3. wipes and reseeds the sample data (select public.demo_reseed())
 *
 * It refuses to run unless NEXT_PUBLIC_DEMO_MODE=1 AND the database is the demo project, so it can
 * never touch production. If a migration fails the build fails, and the demo keeps serving the
 * previous version. See supabase/demo/README.md.
 *
 *   node scripts/demo-migrate.mjs               normal run
 *   node scripts/demo-migrate.mjs --dry-run     list what would be applied
 *   node scripts/demo-migrate.mjs --mark-only a.sql b.sql   record files as applied without running them
 */
import { createClient } from '@supabase/supabase-js'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEMO_SUPABASE_URL = 'https://mkgxfxnvubravxrqvhdi.supabase.co' // same value as lib/demo.ts

// Local runs: read .env.local. On Vercel the values are already in the environment.
const envFile = join(ROOT, '.env.local')
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"(.*)"$/, '$1')
  }
}

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
if (process.env.NEXT_PUBLIC_DEMO_MODE !== '1') {
  console.log('demo-migrate: not the demo (NEXT_PUBLIC_DEMO_MODE is not 1). Nothing to do.')
  process.exit(0)
}
if (url !== DEMO_SUPABASE_URL || !key) {
  console.error('demo-migrate: STOP. Demo mode is on but the database is not the demo project. Refusing to run.')
  process.exit(1)
}

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const markOnly = args.includes('--mark-only') ? new Set(args.slice(args.indexOf('--mark-only') + 1)) : null

const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
const sha = s => createHash('sha256').update(s).digest('hex')

async function apply(name, sql, rerunOnChange = false) {
  const { data, error } = await db.rpc('demo_apply_migration', {
    p_name: name, p_sql: sql, p_checksum: sha(sql ?? ''), p_rerun_on_change: rerunOnChange,
  })
  if (error) throw new Error(error.message)
  return data
}

const dir = join(ROOT, 'supabase', 'migrations')
const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort()

if (markOnly) {
  for (const f of files.filter(f => markOnly.has(f))) {
    const { error } = await db.rpc('demo_apply_migration', { p_name: f, p_sql: '', p_checksum: sha(readFileSync(join(dir, f), 'utf8')) })
    console.log(error ? `  FAILED ${f}: ${error.message}` : `  marked ${f}`)
  }
  process.exit(0)
}

// Migration files carry no order in their names, so run in passes: a file that fails because it
// needs another new file first gets another try after the rest have run.
let pending = files.map(f => ({ f, sql: readFileSync(join(dir, f), 'utf8') }))
let applied = 0
for (let pass = 1; pending.length; pass++) {
  const failed = []
  for (const m of pending) {
    try {
      if (dryRun) { console.log(`  would check ${m.f}`); continue }
      const r = await apply(m.f, m.sql)
      if (r === 'applied') { applied++; console.log(`  applied ${m.f}`) }
      else if (r === 'changed-not-rerun') console.log(`  note: ${m.f} was edited after it was applied; not re-run`)
    } catch (e) { failed.push({ ...m, err: e.message }) }
  }
  if (!failed.length) break
  if (failed.length === pending.length) {
    console.error('demo-migrate: these migrations could not be applied to the demo database:')
    for (const m of failed) console.error(`  ${m.f}: ${m.err}`)
    process.exit(1)
  }
  pending = failed
}

if (!dryRun) {
  for (const f of ['demo_seed.sql', 'demo_lockdown.sql']) {
    const r = await apply(`demo/${f}`, readFileSync(join(ROOT, 'supabase', 'demo', f), 'utf8'), true)
    if (r === 'applied') console.log(`  re-applied supabase/demo/${f}`)
  }
  const { error } = await db.rpc('demo_reseed')
  if (error) { console.error(`demo-migrate: reseed failed: ${error.message}`); process.exit(1) }
}
console.log(`demo-migrate: done. ${applied} new migration(s) applied, sample data reseeded.`)

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireConstruction } from '@/lib/construction-guard'
import { CHART_SITE_TABLE, siteKey } from '@/lib/tank-charts'
import { PageHeader } from '@/components/ui/page-header'
import { SectionCard } from '@/components/ui/section-card'
import { StatTile } from '@/components/ui/stat-tile'
import { TitleIcon } from '@/components/ui/title-icon'
import { MapPin } from '@/components/icons/solar'
import {
  SITE_FILE_KINDS, gradeShort, fmtGallons, titanFields,
  type TitanFacility, type TitanTank, type TitanAtg, type TitanReleaseDetection, type TitanContact,
} from '@/lib/site-titan'

/**
 * The site file (Trae, 12/17/26): one page per site number with what RP Intelligence knows about the store and what
 * 7-Eleven's Titan (S.E.E.D.S.) holds for it: facility info, tanks, ATG, 7-Eleven's contacts, as-built drawings,
 * close-out packages and facility photos. Tables con_site_titan + con_site_files (migration site_titan.sql),
 * loaded by scripts/import-titan-sites.mts and ~/rps-titan/titan_sitefiles.py.
 */

type SiteRow = { id: string; customer_id: string | null; site_number: string; store_brand: string | null; address: string | null; city: string | null; state: string | null; zip: string | null; state_facility_id: string | null; county: string | null; phone: string | null; facility_contact: string | null; facility_contact_phone: string | null; alt_number: string | null; notes: string | null }
type TitanRow = { id: string; titan_facility_id: number; state_facility_id: string | null; facility: TitanFacility; tanks: TitanTank[]; atg: TitanAtg | null; release_detection: TitanReleaseDetection | null; contacts: TitanContact[]; raw: Record<string, unknown>; pulled_at: string }
type FileRow = { id: string; kind: string; title: string | null; file_name: string; thumb_path: string | null; content_type: string | null; size_bytes: number | null; file_date: string | null; folder: string | null }

const PHOTOS_SHOWN = 60

function fmtDate(d: string | null | undefined) {
  if (!d) return ''
  const [y, m, day] = d.slice(0, 10).split('-')
  return y && m && day ? `${Number(m)}/${Number(day)}/${y.slice(2)}` : d
}
function fmtSize(n: number | null) {
  if (!n) return ''
  return n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`
}
const core = (s: string) => (s.match(/\d{3,}/)?.[0] ?? s.replace(/[^A-Za-z0-9]/g, '')).slice(0, 20)

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  if (children == null || children === '' || children === false) return null
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground break-words whitespace-pre-line">{children}</dd>
    </div>
  )
}

export default async function SiteFilePage({ params, searchParams }: {
  params: Promise<{ site: string }>
  searchParams: Promise<{ photos?: string }>
}) {
  const { company_id, canWrite } = await requireConstruction()
  const sn = decodeURIComponent((await params).site).trim().slice(0, 40)
  const key = siteKey(sn)
  if (!key) notFound()
  const allPhotos = (await searchParams).photos === 'all'
  const admin = createAdminClient()
  const like = `%${core(sn)}%`

  const [sitesQ, titanQ, filesQ, chartsQ, jobsQ, dirQ] = await Promise.all([
    admin.from('con_sites').select('id, customer_id, site_number, store_brand, address, city, state, zip, state_facility_id, county, phone, facility_contact, facility_contact_phone, alt_number, notes').eq('company_id', company_id).ilike('site_number', like).limit(50),
    admin.from('con_site_titan').select('id, titan_facility_id, state_facility_id, facility, tanks, atg, release_detection, contacts, raw, pulled_at').eq('company_id', company_id).eq('site_key', key),
    admin.from('con_site_files').select('id, kind, title, file_name, thumb_path, content_type, size_bytes, file_date, folder').eq('company_id', company_id).eq('site_key', key).order('file_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(5000),
    admin.from(CHART_SITE_TABLE).select('tank_chart_id').eq('company_id', company_id).eq('site_key', key).limit(500),
    admin.from('con_jobs').select('site_number, stage').eq('company_id', company_id).ilike('site_number', like).limit(500),
    admin.from('con_directory_sites').select('site_number, brand, address, city, state, zip, phone').eq('company_id', company_id).eq('site_number', sn).limit(1),
  ])

  const sites = ((sitesQ.data ?? []) as SiteRow[]).filter(s => siteKey(s.site_number) === key)
  const site = sites.find(s => s.address) ?? sites[0] ?? null
  const titan = (titanQ.data ?? []) as TitanRow[]
  const files = (filesQ.data ?? []) as FileRow[]
  const charts = new Set((chartsQ.data ?? []).map(c => c.tank_chart_id)).size
  const jobs = (jobsQ.data ?? []).filter(j => siteKey(j.site_number) === key)
  const openJobs = jobs.filter(j => j.stage !== 'complete').length
  const dir = (dirQ.data ?? [])[0] as { brand: string | null; address: string | null; city: string | null; state: string | null; zip: string | null; phone: string | null } | undefined
  if (!site && !titan.length && !files.length && !jobs.length && !dir && !charts) notFound()

  const t = titan[0]
  const fac = t?.facility
  const brand = site?.store_brand ?? dir?.brand ?? fac?.gas_brand ?? null
  const address = site?.address ?? dir?.address ?? fac?.address ?? null
  const cityLine = [site?.city ?? dir?.city ?? fac?.city, [site?.state ?? dir?.state ?? fac?.state, site?.zip ?? dir?.zip ?? fac?.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const full = [address, cityLine].filter(Boolean).join(', ')
  const editHref = canWrite && site?.customer_id ? `/construction/customers/${site.customer_id}/sites/${site.id}` : null
  const base = `/construction/sites/${encodeURIComponent(sn)}`

  const byKind = (k: string) => files.filter(f => f.kind === k)
  const photos = byKind('photo')
  const shownPhotos = allPhotos ? photos : photos.slice(0, PHOTOS_SHOWN)
  const thumbs = new Map<string, string>()
  const thumbPaths = shownPhotos.map(p => p.thumb_path).filter((p): p is string => !!p)
  if (thumbPaths.length) {
    const { data } = await admin.storage.from('construction-docs').createSignedUrls(thumbPaths, 60 * 60)
    for (const d of data ?? []) if (d.path && d.signedUrl) thumbs.set(d.path, d.signedUrl)
  }
  // photos by day, newest day first
  const photoDays: { day: string; items: FileRow[] }[] = []
  for (const p of shownPhotos) {
    const day = p.file_date ?? ''
    const last = photoDays[photoDays.length - 1]
    if (last && last.day === day) last.items.push(p); else photoDays.push({ day, items: [p] })
  }

  const allTanks = titan.flatMap(r => r.tanks ?? [])
  const inUse = allTanks.filter(x => x.in_use)
  const gone = allTanks.filter(x => !x.in_use)

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <PageHeader
        crumbs={[{ label: 'Construction', href: '/construction' }, { label: 'Site Lookup', href: '/construction/sites' }, { label: sn }]}
        icon={<TitleIcon icon={MapPin} tone="info" />}
        title={<>Site {sn}{brand && <span className="ml-3 align-middle text-xs font-semibold px-2 py-0.5 rounded-full bg-gold-soft text-gold border border-gold/30">{brand}</span>}</>}
        description={full ? <a href={`https://maps.apple.com/?q=${encodeURIComponent(full)}`} target="_blank" rel="noreferrer" className="hover:underline">{full}</a> : 'No address on file'}
        actions={<>
          {jobs.length > 0 && <Link href={`/construction/jobs?view=table&q=${encodeURIComponent(sn)}`} className="text-sm px-3 py-1.5 rounded-lg border border-hairline bg-card">{jobs.length} job{jobs.length === 1 ? '' : 's'}{openJobs ? ` · ${openJobs} open` : ''}</Link>}
          <Link href={`/forms/tank-charts?site=${encodeURIComponent(sn)}`} className="text-sm px-3 py-1.5 rounded-lg border border-hairline bg-card">{charts ? `${charts} tank chart${charts === 1 ? '' : 's'}` : 'Tank charts'}</Link>
          {editHref && <Link href={editHref} className="text-sm px-3 py-1.5 rounded-lg border border-hairline bg-card">Edit site</Link>}
        </>}
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatTile value={inUse.length || '–'} label="Tanks in use" />
        <StatTile value={byKind('as_built').length} label="As-built drawings" href={byKind('as_built').length ? '#as_built' : undefined} />
        <StatTile value={byKind('closeout').length} label="Close-out files" href={byKind('closeout').length ? '#closeout' : undefined} />
        <StatTile value={photos.length} label="Facility photos" href={photos.length ? '#photo' : undefined} />
      </div>

      <SectionCard title="Facility" hint={t ? `From 7-Eleven Titan (S.E.E.D.S.), pulled ${fmtDate(t.pulled_at)}, and RP Intelligence's site record` : "RP Intelligence's site record (not in 7-Eleven Titan)"}>
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3">
          <Field label="Store status">{fac?.status}</Field>
          <Field label="State facility ID">{site?.state_facility_id ?? t?.state_facility_id}</Field>
          <Field label="County">{site?.county ?? fac?.county}</Field>
          <Field label="Store phone">{(site?.phone ?? fac?.phone ?? dir?.phone) && <a href={`tel:${(site?.phone ?? fac?.phone ?? dir?.phone)!.replace(/[^\d+]/g, '')}`} className="hover:underline">{site?.phone ?? fac?.phone ?? dir?.phone}</a>}</Field>
          <Field label="Store email">{fac?.email && <a href={`mailto:${fac.email}`} className="hover:underline">{fac.email}</a>}</Field>
          <Field label="Facility contact">{site?.facility_contact && `${site.facility_contact}${site.facility_contact_phone ? ` · ${site.facility_contact_phone}` : ''}`}</Field>
          <Field label="Franchisee">{fac?.franchisee}</Field>
          <Field label="Also known as">{site?.alt_number}</Field>
          <Field label="Facility type">{fac?.facility_type}</Field>
          <Field label="Lease or own">{fac?.lease_own}</Field>
          <Field label="UST owner / operator">{[fac?.ust_owner, fac?.ust_operator].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' / ')}</Field>
          <Field label="Tanks / dispensers">{fac && (fac.ust_count != null || fac.dispensers != null) ? `${fac.ust_count ?? '?'} tanks · ${fac.dispensers ?? '?'} dispensers` : null}</Field>
          <Field label="Hours">{fac?.open_24h ? 'Open 24 hours' : null}</Field>
          <Field label="Market / region">{[fac?.market, fac?.region].filter(Boolean).join(' · ')}</Field>
          <Field label="Remodeled">{fmtDate(fac?.remodel_date)}</Field>
          <Field label="Map">{fac?.lat != null && fac?.lng != null ? <a href={`https://maps.apple.com/?ll=${fac.lat},${fac.lng}&q=${encodeURIComponent(sn)}`} target="_blank" rel="noreferrer" className="hover:underline">{fac.lat.toFixed(5)}, {fac.lng.toFixed(5)}</a> : null}</Field>
        </dl>
        {(fac?.site_notes || fac?.notes || site?.notes) && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Titan site notes">{fac?.site_notes}</Field>
            <Field label="Titan notes">{fac?.notes}</Field>
            <Field label="Our notes">{site?.notes}</Field>
          </div>
        )}
        {titan.length > 1 && <p className="mt-3 text-xs text-muted-foreground">Titan has {titan.length} facility records under this number; tanks and files from all of them are shown.</p>}
      </SectionCard>

      {allTanks.length > 0 && (
        <SectionCard title="Tanks" hint="Gallons and diameter are what the ATG is set to" flush>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground text-left">
                <tr className="border-b border-hairline">
                  <th className="px-4 py-2">Tank</th><th className="px-3 py-2">Grade</th><th className="px-3 py-2 text-right">Gallons</th><th className="px-3 py-2 text-right">Diameter</th>
                  <th className="px-3 py-2">Tank build</th><th className="px-3 py-2">Installed</th><th className="px-3 py-2">Piping</th><th className="px-3 py-2">Leak detection</th><th className="px-3 py-2">Chart</th>
                </tr>
              </thead>
              <tbody>
                {inUse.map((x, i) => <TankRow key={`u${i}`} x={x} />)}
              </tbody>
            </table>
          </div>
          {gone.length > 0 && (
            <details className="border-t border-hairline">
              <summary className="px-4 py-2 text-xs text-muted-foreground cursor-pointer">Removed or closed tanks ({gone.length})</summary>
              <div className="overflow-x-auto"><table className="w-full text-sm text-muted-foreground"><tbody>{gone.map((x, i) => <TankRow key={`g${i}`} x={x} />)}</tbody></table></div>
            </details>
          )}
        </SectionCard>
      )}

      {(t?.atg || t?.release_detection) && (
        <div className="grid gap-5 lg:grid-cols-2">
          {t?.atg && (
            <SectionCard title="ATG (tank gauge)">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
                <Field label="Console">{[t.atg.maker, t.atg.model].filter(Boolean).join(' ') || (t.atg.on_site ? 'On site' : 'None listed')}</Field>
                <Field label="Serial">{t.atg.serial}</Field>
                <Field label="Where it is">{t.atg.location}</Field>
                <Field label="Installed">{[fmtDate(t.atg.installed), t.atg.installed_by && `by ${t.atg.installed_by}`].filter(Boolean).join(' ')}</Field>
                <Field label="Software">{t.atg.software}</Field>
                <Field label="Connection">{[t.atg.connection, t.atg.ip && `${t.atg.ip}${t.atg.port ? `:${t.atg.port}` : ''}`].filter(Boolean).join(' · ')}</Field>
                <Field label="Connected since">{fmtDate(t.atg.connected_since)}</Field>
              </dl>
              {t.atg.notes && <div className="mt-3"><Field label="ATG notes">{t.atg.notes}</Field></div>}
            </SectionCard>
          )}
          {t?.release_detection && (
            <SectionCard title="Release detection">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
                <Field label="Tanks">{t.release_detection.tank_primary}</Field>
                <Field label="Tanks, second method">{t.release_detection.tank_secondary}</Field>
                <Field label="Piping">{t.release_detection.piping_primary}</Field>
                <Field label="Piping, second method">{t.release_detection.piping_secondary}</Field>
                <Field label="Monitoring wells">{t.release_detection.monitoring_wells ? `${t.release_detection.monitoring_wells}${t.release_detection.wells_where ? ` · ${t.release_detection.wells_where}` : ''}` : null}</Field>
                <Field label="Spill / overfill">{[t.release_detection.spill_protection && 'Spill protection', t.release_detection.overfill_protection && 'Overfill protection', t.release_detection.ball_float && 'Ball float', t.release_detection.flow_shutoff && 'Flow shut-off'].filter(Boolean).join(', ')}</Field>
                <Field label="Corrosion protection">{[t.release_detection.tank_cp && 'Tanks', t.release_detection.piping_cp && 'Piping'].filter(Boolean).join(', ')}</Field>
              </dl>
            </SectionCard>
          )}
        </div>
      )}

      {t && t.contacts.length > 0 && (
        <SectionCard title="7-Eleven contacts for this store" flush>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody>
                {t.contacts.map((c, i) => (
                  <tr key={i} className="border-b border-hairline last:border-0">
                    <td className="px-4 py-2 text-muted-foreground whitespace-nowrap">{c.role}</td>
                    <td className="px-3 py-2 font-medium">{c.name}</td>
                    <td className="px-3 py-2">{c.email && <a href={`mailto:${c.email}`} className="text-info hover:underline">{c.email}</a>}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{[c.phone, c.phone2].filter(Boolean).map(p => <a key={p} href={`tel:${p!.replace(/[^\d+]/g, '')}`} className="mr-3 hover:underline">{p}</a>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {SITE_FILE_KINDS.filter(k => k.kind !== 'photo').map(k => {
        const list = byKind(k.kind)
        if (!list.length) return null
        return (
          <section key={k.kind} id={k.kind} className="scroll-mt-20">
            <SectionCard title={`${k.label} (${list.length})`} hint="From 7-Eleven Titan E-Files. Opens in a new tab." flush>
              <ul>
                {list.map(f => (
                  <li key={f.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2 border-b border-hairline last:border-0">
                    <span className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">{fmtDate(f.file_date)}</span>
                    <a href={`${base}/file/${f.id}`} target="_blank" rel="noreferrer" className="flex-1 min-w-[12rem] font-medium text-info hover:underline">{f.title || f.file_name}</a>
                    <span className="text-xs text-muted-foreground">{f.title && f.title !== f.file_name ? `${f.file_name} · ` : ''}{fmtSize(f.size_bytes)}</span>
                    <a href={`${base}/file/${f.id}?download=1`} className="text-xs text-muted-foreground hover:underline">Download</a>
                  </li>
                ))}
              </ul>
            </SectionCard>
          </section>
        )
      })}

      {photos.length > 0 && (
        <section id="photo" className="scroll-mt-20">
          <SectionCard title={`Facility photos (${photos.length})`} hint="From 7-Eleven Titan. Tap a picture to open it full size."
            action={photos.length > PHOTOS_SHOWN ? (allPhotos ? <Link href={`${base}#photo`} className="hover:underline">Show the newest {PHOTOS_SHOWN}</Link> : <Link href={`${base}?photos=all#photo`} className="hover:underline">Show all {photos.length}</Link>) : undefined}>
            <div className="space-y-4">
              {photoDays.map(d => (
                <div key={d.day || 'nodate'}>
                  <p className="rp-label mb-2">{d.day ? fmtDate(d.day) : 'No date'} · {d.items.length}</p>
                  <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-8 gap-2">
                    {d.items.map(p => {
                      const src = p.thumb_path ? thumbs.get(p.thumb_path) : undefined
                      return (
                        <a key={p.id} href={`${base}/file/${p.id}`} target="_blank" rel="noreferrer" title={p.title ?? p.file_name} className="group block">
                          {src ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={src} alt={p.title ?? p.file_name} loading="lazy" className="aspect-square w-full object-cover rounded-md border border-hairline group-hover:opacity-90" />
                          ) : (
                            <span className="aspect-square w-full rounded-md border border-hairline bg-raised flex items-center justify-center text-[10px] text-muted-foreground p-1 text-center break-all">{p.file_name}</span>
                          )}
                          <span className="block mt-0.5 text-[11px] leading-tight text-muted-foreground truncate">{p.title ?? p.file_name}</span>
                        </a>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        </section>
      )}

      {titan.map(r => (
        <details key={r.id} className="rp-card">
          <summary className="px-5 py-3 cursor-pointer text-sm font-medium">Everything Titan has for this store{titan.length > 1 ? ` (Titan facility ${r.titan_facility_id})` : ''}</summary>
          <div className="px-5 pb-5 space-y-4">
            {([['Facility info', r.raw?.facilityinfo], ['Tanks', r.raw?.tankInfo], ['ATG', r.raw?.atg], ['Release detection', r.raw?.rd], ['Vapor recovery', r.raw?.vr]] as const).map(([label, v]) => {
              const rows = titanFields(v)
              if (!rows.length) return null
              return (
                <div key={label}>
                  <p className="rp-label mb-1">{label}</p>
                  <dl className="grid sm:grid-cols-2 gap-x-6 text-xs">
                    {rows.map(([k, val], i) => (
                      <div key={i} className="flex gap-2 py-0.5 border-b border-hairline/60">
                        <dt className="text-muted-foreground w-1/2 shrink-0">{k}</dt><dd className="break-words whitespace-pre-line">{val}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )
            })}
          </div>
        </details>
      ))}
    </div>
  )
}

function TankRow({ x }: { x: TitanTank }) {
  const g = gradeShort(x.grade, x.label)
  const chartHref = x.gallons ? `/forms/tank-charts?gallons=${Math.round(x.gallons)}${x.diameter ? `&diameter=${x.diameter}` : ''}` : null
  return (
    <tr className="border-b border-hairline last:border-0 align-top">
      <td className="px-4 py-2 font-semibold whitespace-nowrap">{x.tank ? `Tank ${x.tank}` : '–'}{x.place === 'AST' ? ' (AST)' : ''}</td>
      <td className="px-3 py-2"><span className="font-medium">{g}</span>{x.grade && g !== x.grade && <span className="block text-xs text-muted-foreground">{x.grade}</span>}{!x.in_use && x.status && <span className="block text-xs">{x.status}{x.removed ? ` ${fmtDate(x.removed)}` : ''}</span>}</td>
      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{fmtGallons(x.gallons)}{x.nominal && x.nominal !== x.gallons && <span className="block text-xs text-muted-foreground">{Math.round(x.nominal).toLocaleString('en-US')} nominal</span>}</td>
      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{x.diameter ? `${x.diameter}"` : ''}</td>
      <td className="px-3 py-2">{[x.material, x.walls].filter(Boolean).join(', ')}{x.compartment && <span className="block text-xs text-muted-foreground">Compartment tank</span>}{x.manifolded_with && <span className="block text-xs text-muted-foreground">Manifolded with {x.manifolded_with}</span>}</td>
      <td className="px-3 py-2 whitespace-nowrap">{fmtDate(x.installed)}</td>
      <td className="px-3 py-2">{[x.piping_material, x.piping_walls].filter(Boolean).join(', ')}{x.piping_installed && <span className="block text-xs text-muted-foreground">{fmtDate(x.piping_installed)}</span>}{x.stps ? <span className="block text-xs text-muted-foreground">{x.stps} STP{x.stps === 1 ? '' : 's'}{x.stp_sump ? ', sump' : ''}</span> : null}</td>
      <td className="px-3 py-2 text-xs">{x.tank_detection}{x.piping_detection && <span className="block text-muted-foreground">{x.piping_detection}</span>}</td>
      <td className="px-3 py-2 whitespace-nowrap">{chartHref && <Link href={chartHref} className="text-info hover:underline text-xs">Find chart</Link>}</td>
    </tr>
  )
}

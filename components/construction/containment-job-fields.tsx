'use client'
import { useState, type ReactNode } from 'react'
import { JobSelect, type JobSelectOption } from '@/components/construction/job-select'

/** A job in the picker: the two lines it shows (`jobChoices` in lib/job-choice.ts) plus the site boxes it fills. */
export type JobOption = JobSelectOption & { site_number: string; facility_name: string; address: string; city: string; zip: string; full_address: string }

const lbl = 'block text-xs font-medium text-gray-600 mb-1'

/**
 * Job picker plus the site fields it fills. Picking a job puts its site number, facility name and address in the
 * boxes right away; each box can still be typed over. Facility name is a pick-or-type list of brands.
 * `split` shows street / city / zip as separate boxes (the test page); otherwise one address line (new test).
 * Shared by the hydro test forms and the ICON fittings survey forms.
 */
export function ContainmentJobFields({ jobs, brands, split, wide, locked, inp, jobLabel, emptyLabel, initial, children, nameField = 'facility_name', nameLabel = 'Facility name', sitePlaceholder = '11009' }: {
  jobs: JobOption[]; brands: string[]; split?: boolean; wide?: boolean; locked?: boolean; inp: string; jobLabel: string; emptyLabel: string
  /** The ICON survey stores the brand as site_name and keeps the address on one line (`wide` = its 3-column edit form). */
  nameField?: string; nameLabel?: string; sitePlaceholder?: string
  initial?: { job_id?: string | null; site_number?: string | null; facility_name?: string | null; address?: string | null; city?: string | null; zip?: string | null }
  children?: ReactNode
}) {
  const [jobId, setJobId] = useState(initial?.job_id ?? '')
  const [site, setSite] = useState(initial?.site_number ?? '')
  const [fac, setFac] = useState(initial?.facility_name ?? '')
  const [addr, setAddr] = useState(initial?.address ?? '')
  const [city, setCity] = useState(initial?.city ?? '')
  const [zip, setZip] = useState(initial?.zip ?? '')

  function pick(id: string) {
    setJobId(id)
    const j = jobs.find(x => x.id === id)
    if (!j) return
    setSite(j.site_number); setFac(j.facility_name)
    if (split) { setAddr(j.address); setCity(j.city); setZip(j.zip) } else setAddr(j.full_address)
  }
  const span = split ? 'col-span-2 sm:col-span-3' : ''
  const jobSelect = <JobSelect jobs={jobs} value={jobId} onChange={pick} name="job_id" emptyLabel={emptyLabel} disabled={locked} inp={inp} />
  const siteBox = <div><label className={lbl}>Site #</label><input name="site_number" value={site} onChange={e => setSite(e.target.value)} placeholder={sitePlaceholder} disabled={locked} className={inp} /></div>
  const facBox = (
    <div>
      <label className={lbl}>{nameLabel}</label>
      <input name={nameField} list="containment-brands" value={fac} onChange={e => setFac(e.target.value)} onFocus={e => e.target.select()} placeholder="Pick or type" autoComplete="off" disabled={locked} className={inp} />
      <datalist id="containment-brands">{brands.map(b => <option key={b} value={b} />)}</datalist>
    </div>
  )
  if (split) return (
    <>
      <div className="sm:col-span-2"><label className={lbl}>{jobLabel}</label>{jobSelect}</div>
      {siteBox}{facBox}{children}
      <div className={span}><label className={lbl}>Street address</label><input name="address" value={addr} onChange={e => setAddr(e.target.value)} disabled={locked} className={inp} /></div>
      <div><label className={lbl}>City</label><input name="city" value={city} onChange={e => setCity(e.target.value)} disabled={locked} className={inp} /></div>
      <div><label className={lbl}>Zip</label><input name="zip" value={zip} onChange={e => setZip(e.target.value)} disabled={locked} className={inp} /></div>
    </>
  )
  if (wide) return (
    <>
      <div className="col-span-2 sm:col-span-3"><label className={lbl}>{jobLabel}</label>{jobSelect}</div>
      {siteBox}{facBox}{children}
      <div className="col-span-2 sm:col-span-3"><label className={lbl}>Address</label><input name="address" value={addr} onChange={e => setAddr(e.target.value)} disabled={locked} className={inp} /></div>
    </>
  )
  return (
    <>
      <div><label className={lbl}>{jobLabel}</label>{jobSelect}</div>
      <div className="grid grid-cols-2 gap-2">{siteBox}{facBox}</div>
      <div><label className={lbl}>Address (street, city, ST zip)</label><input name="address" value={addr} onChange={e => setAddr(e.target.value)} placeholder="6971 Baltimore Annapolis Blvd, Brooklyn, MD 21225" className={inp} /></div>
    </>
  )
}

/**
 * The site file: what 7-Eleven's Titan (S.E.E.D.S.) holds for a store. Pure rules, shared by the import
 * (scripts/import-titan-sites.mts) and the site page (/construction/sites/<site number>).
 * Tables: con_site_titan, con_site_files (migration supabase/migrations/site_titan.sql).
 */

export type TitanFacility = {
  name: string | null
  titan_site_number: string | null
  status: string | null
  address: string | null
  address2: string | null
  city: string | null
  state: string | null
  zip: string | null
  county: string | null
  phone: string | null
  fax: string | null
  email: string | null
  lat: number | null
  lng: number | null
  franchisee: string | null
  remodel_date: string | null
  site_notes: string | null
  notes: string | null
  market: string | null
  region: string | null
  facility_type: string | null
  lease_own: string | null
  gas_brand: string | null
  ust_owner: string | null
  ust_operator: string | null
  ust_count: number | null
  installed_tanks: number | null
  dispensers: number | null
  insured: boolean | null
  open_24h: boolean | null
}

export type TitanTank = {
  tank: string | null
  place: string | null                 // UST / AST
  grade: string | null                 // "Regular (Ethanol)"
  label: string | null                 // ATG label "RUL"
  status: string | null                // "Currently In Use"
  in_use: boolean
  nominal: number | null               // "20000"
  gallons: number | null               // ATG / total capacity (19,782)
  diameter: number | null              // ATG diameter in inches (118.38)
  material: string | null
  walls: string | null
  compartment: boolean
  manifolded_with: string | null
  installed: string | null             // ISO date
  removed: string | null
  out_of_service: string | null
  piping_material: string | null
  piping_walls: string | null
  piping_installed: string | null
  tank_detection: string | null
  piping_detection: string | null
  stp_sump: boolean
  stps: number | null
  high_product: number | null
  delivery_needed: number | null
  low_product: number | null
  water_warning: number | null
  high_water: number | null
}

export type TitanAtg = {
  on_site: boolean
  model: string | null
  maker: string | null
  serial: string | null
  location: string | null
  installed: string | null
  installed_by: string | null
  software: string | null
  connection: string | null
  ip: string | null
  port: number | null
  connected_since: string | null
  notes: string | null
}

export type TitanReleaseDetection = {
  tank_primary: string | null
  tank_secondary: string | null
  piping_primary: string | null
  piping_secondary: string | null
  monitoring_wells: number | null
  wells_where: string | null
  spill_protection: boolean | null
  overfill_protection: boolean | null
  ball_float: boolean | null
  flow_shutoff: boolean | null
  tank_cp: boolean | null
  piping_cp: boolean | null
}

export type TitanContact = { role: string; name: string; email: string | null; phone: string | null; phone2: string | null }

export type TitanRecord = {
  site_number: string
  titan_facility_id: number
  state_facility_id: string | null
  facility: TitanFacility
  tanks: TitanTank[]
  atg: TitanAtg | null
  release_detection: TitanReleaseDetection | null
  contacts: TitanContact[]
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const txt = (v: unknown): string | null => {
  if (v == null) return null
  const s = String(v).replace(/\s+/g, ' ').trim()
  return s ? s : null
}
const multi = (v: unknown): string | null => {
  if (v == null) return null
  const s = String(v).split('\n').map(l => l.trim()).filter(Boolean).join('\n')
  return s || null
}
const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''))
  return Number.isFinite(n) && n !== 0 ? n : null
}
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)
const round = (n: number | null, places: number) => (n == null ? null : Math.round(n * 10 ** places) / 10 ** places)

/** Titan dates come as "2023-05-18T00:00:00", "2022-09-15" or "9/15/2022". Returns YYYY-MM-DD or null. */
export function isoDate(v: unknown): string | null {
  const s = txt(v)
  if (!s) return null
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return m[1] === '0001' || m[1] === '1900' ? null : `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  return null
}

const STATES: Record<string, string> = {
  virginia: 'VA', maryland: 'MD', 'west virginia': 'WV', 'district of columbia': 'DC', pennsylvania: 'PA', delaware: 'DE',
  'north carolina': 'NC', ohio: 'OH', 'new jersey': 'NJ', kentucky: 'KY', tennessee: 'TN',
}
/** "Virginia" -> "VA"; a two-letter code stays. */
export function stateCode(v: unknown): string | null {
  const s = txt(v)
  if (!s) return null
  if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase()
  return STATES[s.toLowerCase()] ?? s
}

/** "Spotsylvania County" -> "Spotsylvania"; "Winchester City" stays as is. */
export function countyName(v: unknown): string | null {
  const s = txt(v)
  return s ? s.replace(/\s+County$/i, '') : null
}

/**
 * The state facility ID in the spelling con_sites uses: Virginia and West Virginia without the dash
 * ("3-044350" -> "3044350", "0-202012" -> "0202012"), Maryland without leading zeros ("0010476" -> "10476").
 */
export function stateFacilityId(titanId: unknown, state: string | null): string | null {
  const s = txt(titanId)
  if (!s) return null
  const digits = s.replace(/[^0-9A-Za-z]/g, '')
  if (!digits) return null
  return state === 'MD' ? digits.replace(/^0+(?=\d)/, '') : digits
}

/** Two facility IDs are the same when only dashes and leading zeros differ. */
export function sameFacilityId(a: string | null, b: string | null): boolean {
  const k = (v: string | null) => (v ?? '').replace(/[^0-9A-Za-z]/g, '').replace(/^0+/, '').toUpperCase()
  return !!k(a) && k(a) === k(b)
}

/** "(826)200-0699" -> "(826) 200-0699"; anything else is kept as typed. */
export function phone(v: unknown): string | null {
  const s = txt(v)
  if (!s) return null
  const d = s.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : s
}

function cleanTank(t: Obj, place: string): TitanTank {
  const status = txt(t.TankStatusDescription)
  return {
    tank: txt(t.TankNbr),
    place,
    grade: txt(t.TankContentsDescription),
    label: txt(t.PollingTankLabel),
    status,
    in_use: !!status && /^currently in use/i.test(status),
    nominal: num(t.Tanksize),
    gallons: num(t.AtgCapacity) ?? num(t.TotalCapacity),
    diameter: round(num(t.AtgDiameter), 3),
    material: txt(t.TankMaterialDescription),
    walls: txt(t.TankSingleDoubleTripleWallDescription),
    compartment: t.CompTank === true,
    manifolded_with: txt(t.ManifoldPartnerTanks) ?? txt(t.SiphonManifoldPartnerTankNumbers),
    installed: isoDate(t.InstDate),
    removed: isoDate(t.TankRemovalDate),
    out_of_service: isoDate(t.TOSDate),
    piping_material: txt(t.PipingMaterialDescription),
    piping_walls: txt(t.PipingSingleDoubleTripleWallDescription),
    piping_installed: isoDate(t.PipingInstDate),
    tank_detection: txt(t.PrimaryTankReleaseDetectionDescription),
    piping_detection: txt(t.PrimaryPipingReleaseDetectionDescription),
    stp_sump: t.STPSumpTypeInstalled === true,
    stps: num(t.NumberOfSTPs),
    high_product: round(num(t.HighProduct), 0),
    delivery_needed: round(num(t.AtgDeliveryNeededLimit), 0),
    low_product: round(num(t.AtgLowProductLimit), 0),
    water_warning: round(num(t.WaterWarning), 2),
    high_water: round(num(t.HighWater), 2),
  }
}

/** Tanks in use first, then by tank number; removed tanks last. */
export function sortTanks(tanks: TitanTank[]): TitanTank[] {
  const n = (t: TitanTank) => Number.parseFloat(t.tank ?? '') || 999
  return [...tanks].sort((a, b) => Number(b.in_use) - Number(a.in_use) || n(a) - n(b) || (a.tank ?? '').localeCompare(b.tank ?? ''))
}

/**
 * One Titan facility as the import pulls it ({store, fac, tankInfo, facilityinfo, atg, rd, vr}, each the `data`
 * of the gateway's facilityProfile answer) turned into the columns of con_site_titan.
 */
export function cleanTitanRecord(rec: { store: string; fac: number; tankInfo?: unknown; facilityinfo?: unknown; atg?: unknown; rd?: unknown }): TitanRecord {
  const fi = obj(rec.facilityinfo)
  const g = obj(fi.GeneralInformation)
  const op = obj(fi.OperationalInformation)
  const other = obj(fi.OtherInformation)
  const hours = obj(fi.OperatingHours)
  const state = stateCode(g.fState)

  const facility: TitanFacility = {
    name: txt(g.FacilityName),
    titan_site_number: txt(g.SiteNumber),
    status: txt(g.FacilityStatus),
    address: txt(g.fAddress1),
    address2: txt(g.fAddress2),
    city: txt(g.fCity),
    state,
    zip: txt(g.fZip),
    county: countyName(g.CountyName),
    phone: phone(g.fPhone),
    fax: phone(g.fFax),
    email: txt(g.fEmail),
    lat: num(other.Latitude),
    lng: num(other.Longitude),
    franchisee: txt(other.fContName),
    remodel_date: isoDate(other.RemodelDate),
    site_notes: multi(other.FacilitySiteNotes),
    notes: multi(other.Notes),
    market: txt(op.Market),
    region: txt(op.OperationalRegion),
    facility_type: txt(op.FacilityType),
    lease_own: txt(op.LeaseOwn),
    gas_brand: txt(op.GasBrand),
    ust_owner: txt(op.USTOwner),
    ust_operator: txt(op.USTOpName),
    ust_count: num(op.NumOfUST),
    installed_tanks: num(op.NumberOfInstalledTanks),
    dispensers: num(op.NumberOfDispensers),
    insured: bool(op.Insured),
    open_24h: hours.StartTime === '00:00:00' && hours.EndTime === '00:00:00' && hours.UseCustomOperatingDays !== true ? true : null,
  }

  const ti = obj(rec.tankInfo)
  const tanks: TitanTank[] = []
  for (const [grp, list] of Object.entries(ti)) {
    if (!Array.isArray(list)) continue
    const place = grp.startsWith('AST') ? 'AST' : 'UST'
    for (const t of list) tanks.push(cleanTank(obj(t), place))
  }

  const a = obj(rec.atg)
  const inst = obj(a.ATGInstallation)
  const conn = obj(a.ATGConnection)
  const st = obj(a.ATGStatus)
  const atg: TitanAtg | null = Object.keys(inst).length || Object.keys(conn).length ? {
    on_site: inst.ATGOnSite === true,
    model: txt(inst.ATGModel),
    maker: txt(inst.ATGManufacturer),
    serial: txt(inst.ATGSerial),
    location: txt(inst.ATGLocation) ?? txt(inst.ATGLocOther),
    installed: isoDate(inst.ATGInstallDate),
    installed_by: txt(inst.ATGInstallContractor),
    software: txt(conn.ATGSoftVer),
    connection: txt(conn.ATGConnectivityDescription),
    ip: txt(conn.ATGIPadd) ?? txt(conn.TcpAddress),
    port: num(conn.TcpPort),
    connected_since: isoDate(conn.ConnectivityDate),
    notes: multi(st.ATGNotes),
  } : null

  const rd = obj(rec.rd)
  const m = obj(rd.RdMethod)
  const w = obj(rd.RdMonitorWell)
  const so = obj(rd.RdSpillandOverfillProtection)
  const cp = obj(rd.RdCorrosionProtection)
  const release_detection: TitanReleaseDetection | null = Object.keys(rd).length ? {
    tank_primary: txt(m.TankReleaseDetectionMethodPrimary),
    tank_secondary: txt(m.TankReleaseDetectionMethodSecondary),
    piping_primary: txt(m.PipingReleaseDetectionMethodPrimary),
    piping_secondary: txt(m.PipingReleaseDetectionMethodSecondary),
    monitoring_wells: num(w.MonitoringWellsCount),
    wells_where: txt(w.MonitoringWellsLocation),
    spill_protection: bool(so.SProtection),
    overfill_protection: bool(so.OProtection),
    ball_float: bool(so.SOballfloat),
    flow_shutoff: bool(so.SOFlowShutOff),
    tank_cp: bool(cp.tCP),
    piping_cp: bool(cp.pCP),
  } : null

  const contacts: TitanContact[] = []
  for (const c of Array.isArray(fi.Contacts) ? fi.Contacts : []) {
    const o = obj(c)
    const name = txt(o.DisplayName) ?? [txt(o.FirstName), txt(o.LastName)].filter(Boolean).join(' ')
    if (!name || o.DisplayOnFacilityProfile === false) continue
    contacts.push({ role: txt(o.ContactType) ?? 'Contact', name, email: txt(o.PrimaryEmailAddress), phone: phone(o.PrimaryPhoneNumber), phone2: phone(o.SecondaryPhoneNumber) })
  }

  return {
    site_number: rec.store,
    titan_facility_id: rec.fac,
    state_facility_id: txt(g.FacilNbr),
    facility,
    tanks: sortTanks(tanks),
    atg,
    release_detection,
    contacts,
  }
}

/** Kinds of site files and how the page names them, in page order. */
export const SITE_FILE_KINDS = [
  { kind: 'as_built', label: 'As-built drawings' },
  { kind: 'closeout', label: 'Close-out packages' },
  { kind: 'photo', label: 'Facility photos' },
  { kind: 'other', label: 'Other files' },
] as const
export type SiteFileKind = (typeof SITE_FILE_KINDS)[number]['kind']

/** Titan's E-Files folder -> our kind. */
export function fileKindForFolder(folder: string | null | undefined): SiteFileKind | null {
  const f = (folder ?? '').toLowerCase().trim()
  if (f === 'as built drawings') return 'as_built'
  if (f === 'close-out package' || f === 'closeout package') return 'closeout'
  if (f === 'facility photos') return 'photo'
  return null
}

/** Grade words the way RPS says them: "Regular (Ethanol)" -> "RUL". Unknown grades come back as Titan wrote them. */
export function gradeShort(grade: string | null, label?: string | null): string | null {
  const l = (label ?? '').trim().toUpperCase()
  if (/^(RUL|MUL|PUL|DSL|KERO|E85|E15|DEF|REC|RUL2|PUL2)$/.test(l)) return l
  const g = (grade ?? '').toLowerCase()
  if (!g) return l || null
  if (/diesel/.test(g)) return 'DSL'
  if (/kero/.test(g)) return 'KERO'
  if (/e-?85/.test(g)) return 'E85'
  if (/e-?15|unleaded 88/.test(g)) return 'E15'
  if (/premium|super/.test(g)) return 'PUL'
  if (/mid|plus/.test(g)) return 'MUL'
  if (/ethanol free|non-?ethanol|rec/.test(g)) return 'REC'
  if (/regular|unleaded/.test(g)) return 'RUL'
  return grade
}

/** "118.38" -> 118.38 in, "19,782 gal" style formatting for the page. */
export function fmtGallons(n: number | null): string {
  return n == null ? '' : `${Math.round(n).toLocaleString('en-US')} gal`
}

/** "AtgDeliveryNeededLimit" -> "Atg delivery needed limit"; Titan's own f-prefixes dropped ("fPhone" -> "Phone"). */
export function fieldLabel(key: string): string {
  const k = key.replace(/^f(?=[A-Z])/, '')
  const words = k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/_/g, ' ').trim()
  const lower = words.toLowerCase().replace(/\b(atg|ust|ast|stp|evr|carb|cp|id|ip|lld|tcp|sim|edim|ustu)\b/g, w => w.toUpperCase())
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

/**
 * Every filled-in value in one of Titan's answers as [label, value] rows, for the site page's
 * "Everything Titan has" box. Titan's internal ids (ref...Id, ...Order) and empty / false / zero values are left out.
 */
export function titanFields(v: unknown, prefix = '', out: [string, string][] = []): [string, string][] {
  if (v == null) return out
  if (Array.isArray(v)) {
    v.forEach((item, i) => {
      const o = item && typeof item === 'object' ? item as Record<string, unknown> : null
      const name = o ? (txt(o.TankNbr) ? `Tank ${txt(o.TankNbr)}` : txt(o.ContactType) ?? `#${i + 1}`) : `#${i + 1}`
      titanFields(item, prefix ? `${prefix} · ${name}` : name, out)
    })
    return out
  }
  if (typeof v === 'object') {
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (/^ref[A-Z]|Id$|IdOrder$|NbrOrder$|^_|OriginalId$|^dataCollectionServiceId$/.test(k)) continue
      titanFields(val, prefix ? `${prefix} · ${fieldLabel(k)}` : fieldLabel(k), out)
    }
    return out
  }
  if (v === false || v === 0 || v === '') return out
  const s = v === true ? 'Yes' : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : (isoDate(v) && /T00:00:00$/.test(String(v)) ? isoDate(v)! : String(v).trim())
  if (s) out.push([prefix || 'Value', s])
  return out
}

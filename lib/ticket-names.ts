/**
 * Names on field tickets: the crew list the ticket reader matches the MECHANICS / HELPER boxes against, and
 * what the reader may learn from a read.
 *
 * The reader learns only with an outside check: the person who emailed the ticket in. When a box is matched to
 * that person, the letters as written in the box ("6B" for GB) are saved to their Words & Lingo row as a misread
 * (database function lingo_learn_misread). A match the reader made on its own, with nothing to confirm it, is
 * never learned, so it cannot teach itself a mistake.
 */

export type CrewPerson = { id: string; name: string; initials: string; alts: string[]; email: string | null; active: boolean }

export type NameRead = {
  technician_name?: string | null
  helper?: string | null
  mechanic_as_written?: string | null
  helper_as_written?: string | null
}

export const cleanPersonName = (n: string) => n.replace(/"[^"]*"/g, ' ').replace(/\s+-\s+.*$/, '').replace(/\s+/g, ' ').trim()

/** Field people only: construction, service techs and the superintendent. Office cards (no field title) stay off the list. */
export const isFieldTitle = (title: string | null | undefined) => /construction|service tech|superintendent|surveyor/i.test(title ?? '')

/** "E5", "F6", "JJ10", "OO15": a letter, sometimes doubled, then its place in the alphabet. */
export function isTruckCode(s: string): boolean {
  const m = s.toUpperCase().match(/^([A-Z])\1?(\d{1,2})$/)
  return !!m && m[1].charCodeAt(0) - 64 === Number(m[2])
}

const token = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** The one set of initials in a box, or null when the box holds several people, a truck number or nothing usable. */
export function singleBoxToken(box: string | null | undefined): string | null {
  const parts = String(box ?? '').split(/[\s,;/&+]+/).map(token).filter(Boolean)
  if (parts.length !== 1) return null
  const t = parts[0]
  return t.length >= 2 && t.length <= 6 && !isTruckCode(t) ? t : null
}

/** Whether a name field names this person: first and last name, or their own initials as a word on their own. */
export function names(text: string | null | undefined, p: CrewPerson): boolean {
  const t = String(text ?? '')
  const words = cleanPersonName(p.name).toLowerCase().split(' ').filter(Boolean)
  const lower = t.toLowerCase()
  if (words.length >= 2 && lower.includes(words[0]) && lower.includes(words[words.length - 1])) return true
  const tokens = new Set(t.split(/[\s,;/&+()]+/).map(token).filter(Boolean))
  return [p.initials, ...p.alts].some(i => tokens.has(token(i)))
}

/** Whether a read puts this person in the mechanic or helper box. */
export const readNames = (read: NameRead, p: CrewPerson) => names(read.technician_name, p) || names(read.helper, p)

/**
 * Misreads to learn for the person who emailed the ticket in. `earlier` is a first read that missed him, when a
 * second look found him: its letters in the same box were a misread too.
 */
export function misreadsToLearn(sender: CrewPerson, read: NameRead, earlier?: NameRead): string[] {
  const box: 'mechanic' | 'helper' | null = names(read.technician_name, sender) ? 'mechanic' : names(read.helper, sender) ? 'helper' : null
  if (!box) return []
  const written = (r?: NameRead) => (box === 'mechanic' ? r?.mechanic_as_written : r?.helper_as_written)
  const own = new Set([sender.initials, ...sender.alts].map(token))
  const out = [singleBoxToken(written(read)), singleBoxToken(written(earlier))].filter((t): t is string => !!t && !own.has(t))
  return [...new Set(out)]
}

/** The "Crew initials" line given to the reader with every ticket. */
export function crewLine(crew: CrewPerson[]): string {
  return [...crew]
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
    .map(p => `${[p.initials, ...p.alts.filter(a => a !== p.initials)].join(' or ')} = ${p.name}${p.active ? '' : ' (no longer with the company)'}`)
    .join('; ')
}

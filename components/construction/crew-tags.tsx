import Link from 'next/link'
import { cn } from '@/lib/utils'

/** One person's initials as a small tag. Hover shows the name. */
export function CrewTag({ initials, name, lead, className }: { initials: string; name?: string; lead?: boolean; className?: string }) {
  return (
    <span title={name && name !== initials ? `${name}${lead ? ' (lead)' : ''}` : undefined}
      className={cn('inline-flex items-center rounded border px-1 py-px text-[10px] font-bold leading-tight tracking-wide', lead ? 'border-foreground/60 bg-foreground text-background' : 'border-foreground/25 bg-background/70 text-foreground', className)}>
      {initials}
    </span>
  )
}

/** The row of initials on a calendar entry. Clicking it opens the Crew Board for that day. */
export function CrewTags({ crew, names, date, className }: { crew: string[]; names?: Record<string, string>; date?: string; className?: string }) {
  if (!crew.length) return null
  const tags = <span className={cn('inline-flex flex-wrap gap-0.5', className)}>{crew.map(c => <CrewTag key={c} initials={c} name={names?.[c.toUpperCase()]} />)}</span>
  return date
    ? <Link href={`/construction/crew?date=${date}`} title="See where everyone is this day" className="inline-block hover:opacity-75" data-no-row-nav>{tags}</Link>
    : tags
}

import Link from 'next/link'
import { cn } from '@/lib/utils'
import type { ShortcutTarget } from '@/lib/shortcuts'
import type { CardStyle } from '@/lib/ui-prefs'
import { DepartmentCard } from '@/components/dashboard/department-card'
import { ShortcutRemove } from './shortcut-remove'

// Where the shortcuts made from the main menu show (Trae, 12/11/26; rules in lib/shortcuts.ts). Each one has a small X
// that shows when it is pointed at, to take it off.

/** The Menu bar: a strip of buttons across the top of every page, computer screen only. Nothing is drawn without shortcuts. */
export function ShortcutBar({ items }: { items: ShortcutTarget[] }) {
  if (!items.length) return null
  return (
    // pr-16 keeps the last button clear of the bell in the top right corner.
    <nav aria-label="Shortcuts" className="hidden flex-wrap items-center gap-1.5 border-b border-border bg-card/70 py-1.5 pl-4 pr-16 md:flex print:hidden">
      {items.map(s => (
        <span key={s.href} className="group relative inline-flex">
          <Link href={s.href} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card py-1 pl-2.5 pr-6 text-xs font-semibold text-foreground transition-colors hover:border-amber-brand/60">
            <s.icon className="size-4 shrink-0 text-gold" />
            {s.label}
          </Link>
          <ShortcutRemove place="bar" href={s.href} label={s.label} className="absolute right-1 top-1/2 -translate-y-1/2" />
        </span>
      ))}
    </nav>
  )
}

/** My Plate's squares, left of Clock In / Clock Out, square 1 first (right above "My plate"). Same look as the counts in the header. */
export function PlateShortcuts({ items }: { items: ShortcutTarget[] }) {
  if (!items.length) return null
  return (
    <div className="flex min-w-0 flex-wrap gap-2 text-xs" aria-label="Shortcuts">
      {items.map(s => (
        <span key={s.href} className="group relative inline-flex">
          <Link href={s.href} className="inline-flex items-center gap-1.5 rounded border border-border bg-card py-1 pl-2 pr-6 font-semibold text-foreground transition-colors hover:border-amber-brand/60">
            <s.icon className="size-3.5 shrink-0 text-gold" />
            {s.label}
          </Link>
          <ShortcutRemove place="plate" href={s.href} label={s.label} className="absolute right-1 top-1/2 -translate-y-1/2" />
        </span>
      ))}
    </div>
  )
}

/** A Dashboard square for a shortcut, drawn like the department squares, so it moves around with them. */
export function ShortcutCard({ item, look, className }: { item: ShortcutTarget; look: CardStyle; className?: string }) {
  return (
    <div className={cn('group relative h-full', className)}>
      <DepartmentCard cardKey="shortcut" look={look} href={item.href} title={item.label} icon={item.icon} figures={[]} note="Shortcut" />
      <ShortcutRemove place="dashboard" href={item.href} label={item.label} className="absolute bottom-3 right-3 size-6" />
    </div>
  )
}

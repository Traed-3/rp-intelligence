import { SHORTCUT_PLACES, type ShortcutPlace, type ShortcutTarget } from '@/lib/shortcuts'
import { ShortcutRemove } from '@/components/shortcuts/shortcut-remove'

/** The shortcuts the person made, by place, with an X to take one off; and how to make one. */
export function ShortcutList({ lists }: { lists: Record<ShortcutPlace, ShortcutTarget[]> }) {
  return (
    <section className="rp-card mt-5 overflow-hidden">
      <div className="rp-card-head"><h2 className="rp-card-title">Shortcuts</h2></div>
      <div className="space-y-3 px-5 py-4 text-sm">
        <p className="text-muted-foreground">Right-click any page in the main menu and pick <b className="text-foreground">Create shortcut on</b>: Menu bar (the page becomes an entry of the left menu; drag it to any section there), My Plate (the squares beside Clock In / Clock Out) or Dashboard (a square you can move around like the others).</p>
        {SHORTCUT_PLACES.map(p => (
          <div key={p.key}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{p.label}</p>
            {lists[p.key].length ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {lists[p.key].map(s => (
                  <span key={s.href} className="group relative inline-flex items-center gap-1.5 rounded-md border border-border bg-card py-1 pl-2.5 pr-6 text-xs font-semibold">
                    <s.icon className="size-4 text-gold" />{s.label}
                    <ShortcutRemove place={p.key} href={s.href} label={s.label} className="absolute right-1 top-1/2 -translate-y-1/2 opacity-70" />
                  </span>
                ))}
              </div>
            ) : <p className="mt-1 text-xs text-muted-foreground">None yet.</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

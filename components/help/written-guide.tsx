import Link from 'next/link'
import { LifeBuoy } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'
import type { WrittenGuide } from '@/lib/help-guides/types'

// One written guide (lib/help-guides/*): a list of parts, each a short numbered list. Same look as the RPMail guide.
export function WrittenGuidePage({ guide }: { guide: WrittenGuide }) {
  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={LifeBuoy} tone="navy" />{guide.title}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{guide.summary}</p>
        </div>
        <div className="flex items-center gap-3 print:hidden">
          {guide.open && <Link href={guide.open.href} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground">{guide.open.label}</Link>}
          <Link href="/help" className="text-sm text-muted-foreground hover:text-foreground">← Technical Help</Link>
        </div>
      </div>
      <nav className="rp-card p-4 mb-5 print:hidden" aria-label="In this guide">
        <p className="rp-label mb-2">In this guide</p>
        <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 list-decimal pl-5">
          {guide.parts.map(p => <li key={p.id}><a className="hover:underline" href={'#' + p.id}>{p.title}</a></li>)}
        </ol>
      </nav>
      <div className="space-y-4">
        {guide.parts.map((p, n) => (
          <section key={p.id} id={p.id} className="rp-card p-5 scroll-mt-20 break-inside-avoid">
            <h2 className="font-semibold text-foreground mb-2">{n + 1}. {p.title}</h2>
            <ol className="list-decimal pl-5 space-y-1.5 text-sm text-foreground">{p.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            {p.note && <p className="mt-3 rounded-md bg-info-soft border border-info/30 px-3 py-2 text-sm text-foreground">{p.note}</p>}
          </section>
        ))}
      </div>
    </div>
  )
}

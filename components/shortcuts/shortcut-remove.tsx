'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { saveShortcut } from '@/app/(app)/settings/personalize/actions'
import type { ShortcutPlace } from '@/lib/shortcuts'

/** The small X on a shortcut: takes it off that place (it stays in the menu, and can be put back by right-clicking it there). */
export function ShortcutRemove({ place, href, label, className }: { place: ShortcutPlace; href: string; label: string; className?: string }) {
  const router = useRouter()
  const [pending, run] = useTransition()
  return (
    <button type="button" disabled={pending} title={`Take the ${label} shortcut off`} aria-label={`Take the ${label} shortcut off`}
      onClick={e => { e.preventDefault(); e.stopPropagation(); run(async () => { await saveShortcut(place, href, false); router.refresh() }) }}
      className={cn('flex size-4 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-danger/10 hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 disabled:opacity-40 [@media(hover:none)]:opacity-70', className)}>
      <X className="size-3" strokeWidth={2.5} />
    </button>
  )
}

import type { ReactNode } from 'react'

// Written guides in Technical Help: one file per guide in this folder, listed in ./index.ts.
// A guide is plain steps in the words the screens use. Keep it in step with the screens when a button or label changes.

export type GuidePart = { id: string; title: string; steps: ReactNode[]; note?: ReactNode }

export type WrittenGuide = {
  slug: string
  title: string
  /** One line for the tile on /help and under the title. */
  summary: string
  /** Who it is for, shown as a small tag. */
  audience: string
  /** Which list it goes under on /help. */
  group: 'field' | 'office'
  /**
   * Who gets to see it: anyone who has one of these menu entries (`nav`, the href in lib/nav-items.ts) or whose role
   * may open `path` (lib/role-access.ts). A guide is never shown to someone who cannot open the pages it describes.
   */
  needs: { nav?: string[]; path?: string }
  /** An office guide for a page the field also has in its menu: keep it off the techs', mechanics' and shop employees' list. */
  officeOnly?: boolean
  /** The page the guide is about, offered as a button at the top. */
  open?: { href: string; label: string }
  parts: GuidePart[]
}

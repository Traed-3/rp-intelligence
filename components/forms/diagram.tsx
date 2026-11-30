import type { CSSProperties } from 'react'
import type { Diagram, Role, Shape } from '@/lib/form-diagram'

/** The drawing palette on screen: theme variables, so the picture follows light / dark and the app's navy and gold. */
const C: Record<Role, string> = {
  ink: 'var(--foreground)', navy: 'var(--primary)', gold: 'var(--gold)', paper: 'var(--card)', muted: 'var(--muted-foreground)',
  concrete: 'color-mix(in oklab, var(--foreground) 24%, var(--card))',
  soil: 'color-mix(in oklab, var(--foreground) 9%, var(--card))',
  sump: 'color-mix(in oklab, var(--primary) 16%, var(--card))',
  steel: 'color-mix(in oklab, var(--foreground) 50%, var(--card))',
}
const col = (r?: Role) => (r ? C[r] : 'none')

/**
 * A form drawing (lib/form-diagram.ts) as inline SVG. `active` is the measurement letter being typed: its arrow goes
 * bold and the other letters fade, so the tech sees which distance the box is asking for.
 */
export function FormDiagram({ diagram, active, className }: { diagram: Diagram; active?: string | null; className?: string }) {
  const look = (s: Shape): { style?: CSSProperties; bump: number } => {
    if (!active || !s.dim) return { bump: 0 }
    return s.dim === active ? { bump: 1.2 } : { style: { opacity: 0.3 }, bump: 0 }
  }
  return (
    <svg viewBox={`0 0 ${diagram.w} ${diagram.h}`} role="img" aria-label={diagram.title} className={className} style={{ fontFamily: 'inherit' }}>
      <title>{diagram.title}</title>
      {diagram.shapes.map((s, i) => {
        const { style, bump } = look(s)
        const tr = { style: { transition: 'opacity 150ms', ...style } }
        switch (s.k) {
          case 'rect': return <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} fill={col(s.fill)} stroke={col(s.stroke)} strokeWidth={s.sw} {...tr} />
          case 'line': return <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={col(s.stroke)} strokeWidth={(s.sw ?? 1) + bump} strokeDasharray={s.dash} strokeLinecap="round" {...tr} />
          case 'circle': return <circle key={i} cx={s.cx} cy={s.cy} r={s.r + (s.fill === 'gold' ? bump : 0)} fill={col(s.fill)} stroke={col(s.stroke)} strokeWidth={s.sw} {...tr} />
          case 'path': return <path key={i} d={s.d} fill={col(s.fill)} stroke={col(s.stroke)} strokeWidth={s.sw} strokeLinejoin="round" {...tr} />
          case 'text': return <text key={i} x={s.x} y={s.y} fontSize={s.size} fontWeight={s.bold ? 700 : 400} textAnchor={s.anchor ?? 'start'} fill={col(s.fill)} {...tr}>{s.text}</text>
        }
      })}
    </svg>
  )
}

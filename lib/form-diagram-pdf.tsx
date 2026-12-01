/** The form drawings (lib/form-diagram.ts) for @react-pdf/renderer: same shapes as the screen, in the print palette. */
import { Svg, Rect, Line, Circle, Path, Text } from '@react-pdf/renderer'
import { type Diagram, type Role, PRINT_COLORS } from '@/lib/form-diagram'

const col = (r?: Role) => (r ? PRINT_COLORS[r] : 'none')

export function PdfDiagram({ diagram, width }: { diagram: Diagram; width: number }) {
  return (
    <Svg viewBox={`0 0 ${diagram.w} ${diagram.h}`} style={{ width, height: (width * diagram.h) / diagram.w }}>
      {diagram.shapes.map((s, i) => {
        switch (s.k) {
          case 'rect': return <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} ry={s.rx} fill={col(s.fill)} stroke={col(s.stroke)} strokeWidth={s.sw} />
          case 'line': return <Line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={col(s.stroke)} strokeWidth={s.sw ?? 1} strokeDasharray={s.dash} />
          case 'circle': return <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill={col(s.fill)} stroke={col(s.stroke)} strokeWidth={s.sw} />
          case 'path': return <Path key={i} d={s.d} fill={col(s.fill)} stroke={col(s.stroke)} strokeWidth={s.sw} />
          // react-pdf's SVG text takes its font from `style`, which its types only describe as presentation attributes.
          case 'text': return <Text key={i} x={s.x} y={s.y} fill={col(s.fill)} textAnchor={s.anchor ?? 'start'} style={{ fontSize: s.size, fontFamily: s.bold ? 'Helvetica-Bold' : 'Helvetica' } as never}>{s.text}</Text>
        }
      })}
    </Svg>
  )
}

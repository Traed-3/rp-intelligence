/**
 * Line drawings for the field forms (Twist-Lok survey, droptube installation), redrawn from the paper sheets in the
 * app's navy and gold. PURE: each drawing is a flat list of shapes, so the same picture goes on the phone screen
 * (components/forms/diagram.tsx) and into the PDF (lib/form-diagram-pdf.tsx).
 *
 * Colors are named by what they are (`navy` outline, `gold` measurement) and each renderer maps them to its palette.
 * A shape with `dim` belongs to that measurement letter: the screen thickens it while that box is being typed in.
 */
export type Role = 'ink' | 'navy' | 'gold' | 'concrete' | 'soil' | 'sump' | 'paper' | 'muted' | 'steel'
type Tag = { dim?: string }
export type Shape = Tag & (
  | { k: 'rect'; x: number; y: number; w: number; h: number; rx?: number; fill?: Role; stroke?: Role; sw?: number }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: Role; sw?: number; dash?: string }
  | { k: 'circle'; cx: number; cy: number; r: number; fill?: Role; stroke?: Role; sw?: number }
  | { k: 'path'; d: string; fill?: Role; stroke?: Role; sw?: number }
  | { k: 'text'; x: number; y: number; text: string; size: number; anchor?: 'start' | 'middle' | 'end'; bold?: boolean; fill: Role }
)
export type Diagram = { w: number; h: number; title: string; shapes: Shape[] }

/** Hex palette for paper (the PDF). The screen uses the theme's CSS variables instead. */
export const PRINT_COLORS: Record<Role, string> = {
  ink: '#152237', navy: '#14305a', gold: '#b07c0c', concrete: '#c5cbd5', soil: '#e8ebf0', sump: '#dbe4f2', paper: '#ffffff', muted: '#6b7280', steel: '#8690a2',
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** A measurement: gold line with an arrowhead at each end and the letter in a gold dot (at `t` along the line). */
function dimLine(dim: string, x1: number, y1: number, x2: number, y2: number, t = 0.5): Shape[] {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len, px = -uy, py = ux, a = 6, b = 2.6
  const head = (x: number, y: number, s: number): Shape => ({
    k: 'path', dim, fill: 'gold',
    d: `M${r1(x)} ${r1(y)} L${r1(x + s * a * ux + b * px)} ${r1(y + s * a * uy + b * py)} L${r1(x + s * a * ux - b * px)} ${r1(y + s * a * uy - b * py)} Z`,
  })
  const bx = x1 + (x2 - x1) * t, by = y1 + (y2 - y1) * t
  return [
    { k: 'line', dim, x1, y1, x2, y2, stroke: 'gold', sw: 1.4 },
    head(x1, y1, 1), head(x2, y2, -1),
    { k: 'circle', dim, cx: bx, cy: by, r: 8, fill: 'gold' },
    { k: 'text', dim, x: bx, y: by + 3.4, text: dim, size: 9.5, anchor: 'middle', bold: true, fill: 'paper' },
  ]
}
/** Thin dashed line carrying an edge out to where the measurement arrow sits. */
const ext = (x1: number, y1: number, x2: number, y2: number, dim?: string): Shape => ({ k: 'line', dim, x1, y1, x2, y2, stroke: 'muted', sw: 0.6, dash: '2 2' })
/** A label with a thin line to the part it names. */
const callout = (text: string, x: number, y: number, tx: number, ty: number): Shape[] => [
  { k: 'text', x, y, text, size: 7, bold: true, fill: 'ink' },
  // Helvetica bold capitals run about 0.66 of the type size each; start the line a little past the last letter.
  { k: 'line', x1: x + text.length * 7 * 0.66 + 4, y1: y - 2.5, x2: tx, y2: ty, stroke: 'ink', sw: 0.6 },
]

/** Twist-Lok survey, side view: manhole, the sump riser with its lid off, and dimensions A, B and C. */
export function twistlokSection(): Diagram {
  return { w: 360, h: 240, title: 'Side view of the sump under the manhole: A is the manhole opening, B and C are depths below the manhole cover', shapes: [
    { k: 'rect', x: 0, y: 78, w: 72, h: 162, fill: 'soil' }, { k: 'rect', x: 288, y: 78, w: 72, h: 162, fill: 'soil' },
    { k: 'rect', x: 0, y: 50, w: 86, h: 28, fill: 'concrete', stroke: 'navy', sw: 0.8 }, { k: 'rect', x: 274, y: 50, w: 86, h: 28, fill: 'concrete', stroke: 'navy', sw: 0.8 },
    { k: 'line', x1: 72, y1: 78, x2: 72, y2: 240, stroke: 'navy', sw: 0.8 }, { k: 'line', x1: 288, y1: 78, x2: 288, y2: 240, stroke: 'navy', sw: 0.8 },
    // sump body (canopy) and the riser on top of it
    { k: 'path', d: 'M96 240 V168 Q96 150 114 150 H246 Q264 150 264 168 V240', fill: 'sump', stroke: 'navy', sw: 1.6 },
    { k: 'path', d: 'M138 150 L146 108 H214 L222 150 Z', fill: 'sump', stroke: 'navy', sw: 1.6 },
    { k: 'text', x: 180, y: 126, text: 'TOP OF SUMP', size: 6.5, anchor: 'middle', bold: true, fill: 'ink' },
    { k: 'text', x: 180, y: 135, text: 'LID REMOVED', size: 6.5, anchor: 'middle', bold: true, fill: 'ink' },
    { k: 'text', x: 180, y: 204, text: 'SUMP', size: 9, anchor: 'middle', bold: true, fill: 'navy' },
    // manhole ring and cover
    { k: 'rect', x: 78, y: 45, w: 14, h: 9, rx: 1.5, fill: 'navy' }, { k: 'rect', x: 268, y: 45, w: 14, h: 9, rx: 1.5, fill: 'navy' },
    { k: 'rect', x: 92, y: 47, w: 176, h: 5, fill: 'steel' },
    ...callout('MANHOLE RING', 2, 34, 79, 46),
    // A
    ext(92, 44, 92, 20, 'A'), ext(268, 44, 268, 20, 'A'),
    ...dimLine('A', 92, 26, 268, 26),
    { k: 'text', x: 180, y: 12, text: '36 IN. MINIMUM OPENING', size: 7, anchor: 'middle', bold: true, fill: 'ink' },
    // B and C, both measured down from the bottom of the cover
    ext(214, 108, 238, 108, 'B'), ...dimLine('B', 232, 53, 232, 108),
    ext(246, 150, 258, 150, 'C'), ...dimLine('C', 252, 53, 252, 150, 0.62),
  ] }
}

/** Twist-Lok survey, top view: manhole ring, sump, and the opening measured across twice (D and E). */
export function twistlokPlan(): Diagram {
  const cx = 172, cy = 124
  return { w: 290, h: 240, title: 'Top view: D and E are the inside diameter of the sump opening measured at two positions, 90 degrees apart', shapes: [
    { k: 'circle', cx, cy, r: 104, fill: 'concrete', stroke: 'navy', sw: 1.6 },
    { k: 'circle', cx, cy, r: 90, fill: 'sump', stroke: 'navy', sw: 1 },
    { k: 'circle', cx, cy, r: 58, fill: 'paper', stroke: 'navy', sw: 1.8 },
    ...callout('MANHOLE RING', 2, 12, cx - 71, cy - 71),
    ...callout('SUMP', 2, 32, cx - 56, cy - 56),
    ...callout('SUMP OPENING', 2, 52, cx - 41, cy - 41),
    ...dimLine('D', cx, cy - 58, cx, cy + 58, 0.26),
    ...dimLine('E', cx - 58, cy, cx + 58, cy, 0.76),
  ] }
}

/** Droptube step 1: the tank stick down the fill riser, A measured from the bottom of the tank to the sealing surface. */
export function droptubeTank(): Diagram {
  return { w: 300, h: 262, title: 'Tank stick standing on the bottom of the tank: A runs from the bottom of the tank up to the sealing surface', shapes: [
    { k: 'line', x1: 60, y1: 40, x2: 240, y2: 40, stroke: 'muted', sw: 1 },
    { k: 'rect', x: 126, y: 26, w: 48, h: 32, rx: 3, fill: 'concrete', stroke: 'navy', sw: 1.2 },
    { k: 'rect', x: 142, y: 58, w: 16, h: 48, fill: 'soil', stroke: 'navy', sw: 1.2 },
    { k: 'circle', cx: 150, cy: 172, r: 68, fill: 'sump', stroke: 'navy', sw: 2 },
    { k: 'line', x1: 150, y1: 6, x2: 150, y2: 240, stroke: 'ink', sw: 2.4 },
    { k: 'line', x1: 132, y1: 46, x2: 168, y2: 46, stroke: 'gold', sw: 2.6, dim: 'A' },
    ...callout('SEALING SURFACE', 2, 49, 131, 46.5),
    { k: 'text', x: 2, y: 58, text: 'Verify its location first', size: 6.2, fill: 'muted' },
    ...callout('BOTTOM OF TANK', 2, 256, 149, 241),
    { k: 'text', x: 156, y: 16, text: 'TANK STICK', size: 6.5, bold: true, fill: 'ink' },
    ext(168, 46, 262, 46, 'A'), ext(150, 240, 262, 240, 'A'),
    ...dimLine('A', 256, 46, 256, 240),
  ] }
}

/** Droptube steps 3 and 5: the droptube laid beside the tank stick, marked at A and B, the bottom 3-1/2 in. short. */
export function droptubeLayout(): Diagram {
  const ticks: Shape[] = Array.from({ length: 31 }, (_, i): Shape => ({ k: 'line', x1: 30 + i * 10, y1: 72, x2: 30 + i * 10, y2: i % 5 ? 76 : 80, stroke: 'ink', sw: 0.5 }))
  return { w: 360, h: 116, title: 'Droptube laid next to the tank stick: sealing surface at A, top of the overfill valve at B, bottom of the tube 3-1/2 inches short of the end of the stick', shapes: [
    { k: 'rect', x: 14, y: 72, w: 316, h: 9, fill: 'paper', stroke: 'ink', sw: 0.8 }, ...ticks,
    { k: 'rect', x: 40, y: 46, w: 100, h: 18, fill: 'sump', stroke: 'navy', sw: 1.2 },
    { k: 'rect', x: 140, y: 42, w: 46, h: 26, rx: 2, fill: 'concrete', stroke: 'navy', sw: 1.2 },
    { k: 'path', d: 'M186 46 H296 L310 64 H186 Z', fill: 'sump', stroke: 'navy', sw: 1.2 },
    { k: 'text', x: 163, y: 58, text: 'VALVE', size: 6.2, anchor: 'middle', bold: true, fill: 'ink' },
    { k: 'line', dim: 'A', x1: 40, y1: 30, x2: 40, y2: 86, stroke: 'gold', sw: 2 },
    { k: 'circle', dim: 'A', cx: 40, cy: 20, r: 8, fill: 'gold' }, { k: 'text', dim: 'A', x: 40, y: 23.4, text: 'A', size: 9.5, anchor: 'middle', bold: true, fill: 'paper' },
    { k: 'line', dim: 'B', x1: 140, y1: 30, x2: 140, y2: 86, stroke: 'gold', sw: 2 },
    { k: 'circle', dim: 'B', cx: 140, cy: 20, r: 8, fill: 'gold' }, { k: 'text', dim: 'B', x: 140, y: 23.4, text: 'B', size: 9.5, anchor: 'middle', bold: true, fill: 'paper' },
    { k: 'line', x1: 330, y1: 30, x2: 330, y2: 86, stroke: 'ink', sw: 2 },
    ext(310, 64, 310, 30),
    { k: 'line', x1: 310, y1: 36, x2: 330, y2: 36, stroke: 'ink', sw: 0.8 },
    { k: 'text', x: 320, y: 27, text: '3-1/2 IN.', size: 6.2, anchor: 'middle', bold: true, fill: 'ink' },
    { k: 'text', x: 292, y: 40, text: '2 IN. 45° CUT', size: 6.2, anchor: 'end', bold: true, fill: 'ink' },
    { k: 'text', x: 40, y: 100, text: 'SEALING SURFACE', size: 6.2, anchor: 'middle', bold: true, fill: 'ink' },
    { k: 'text', x: 140, y: 100, text: 'TOP OF OVERFILL VALVE', size: 6.2, anchor: 'middle', bold: true, fill: 'ink' },
    { k: 'text', x: 346, y: 100, text: 'BOTTOM OF TANK STICK', size: 6.2, anchor: 'end', bold: true, fill: 'ink' },
  ] }
}

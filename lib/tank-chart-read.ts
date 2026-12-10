// Reads a tank chart file (PDF or photo) with Claude: the tank's size and the chart itself, line by line.
// One file can hold several charts (a manufacturer's chart book), so the answer is a list.
// Nothing here saves anything: the route that calls it writes the rows, and every chart stays editable.
import Anthropic from '@anthropic-ai/sdk'
import { type ChartPoint, cleanPoints } from '@/lib/tank-charts'
import { noteOutOfCredit } from '@/lib/anthropic-credit'
import { logClaudeUsage } from '@/lib/ai-usage'

const MODEL = process.env.TANK_CHART_MODEL ?? 'claude-opus-5-5'
const FALLBACK_MODEL = 'claude-opus-4-8'
export const MAX_CHARTS_PER_FILE = 12

export type ChartRead = {
  title: string; manufacturer: string | null
  capacity_gallons: number | null; nominal_gallons: number | null; diameter_in: number | null; length_in: number | null
  page: number | null; points: ChartPoint[]
}

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['charts'],
  properties: {
    charts: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['title', 'manufacturer', 'capacity_gallons', 'diameter_in', 'length_in', 'page', 'table'],
        properties: {
          title: { type: 'string', description: 'Short name a tech would recognise, e.g. "Xerxes 12,000 gal DW 10 ft" or "Steel 10,000 gal 96 in SW".' },
          manufacturer: { type: ['string', 'null'] },
          capacity_gallons: { type: ['number', 'null'], description: 'Nominal size of the tank in gallons as printed in the heading (e.g. 12000 for a "12,000 Gallon" tank). null if no size is printed.' },
          diameter_in: { type: ['number', 'null'], description: 'Inside diameter of the tank in inches (the depth on the last line of the table if not printed).' },
          length_in: { type: ['number', 'null'], description: 'Tank length in inches, only if printed.' },
          page: { type: ['integer', 'null'], description: 'Page of the file this chart starts on (1 = first).' },
          table: { type: 'string', description: 'The chart, one line per row, as "inches,gallons" with plain decimal numbers and no thousands separators, e.g. "105,11200". Every row that is printed, in order.' },
        },
      },
    },
  },
} as const

const SYSTEM = `You transcribe underground and aboveground storage tank charts (calibration / strapping / dipstick charts: liquid depth in inches against gallons) for Rappahannock Petroleum, a petroleum equipment contractor. A technician will set an overfill prevention valve from the numbers you give, so accuracy matters more than completeness.

Rules:
- Copy only what is printed. Never estimate, interpolate, round or fill in a row you cannot read. If a row is unreadable, leave it out.
- One entry per tank size. A file can hold several charts; return each one, at most ${MAX_CHARTS_PER_FILE}. If the file holds more, return the first ${MAX_CHARTS_PER_FILE}.
- Charts are often printed in several side-by-side column pairs (inches, gallons, inches, gallons ...). Read down each pair, then the next pair, so the rows come out in order of depth.
- Fractions of an inch become decimals (104 1/2 -> 104.5). Depth printed in feet and inches becomes inches.
- If the chart is in litres or centimetres only, or the file is not a tank chart at all, return an empty list.`

function sniffImage(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' | null {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg'
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png'
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  if (buf.subarray(0, 3).toString() === 'GIF') return 'image/gif'
  return null
}
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null

/** The model's "inches,gallons" lines. Anything that is not exactly two numbers is dropped. */
export function tableFromModel(table: unknown): ChartPoint[] {
  if (typeof table !== 'string') return []
  const rows: ChartPoint[] = []
  for (const line of table.split('\n')) {
    const parts = line.trim().split(',')
    if (parts.length !== 2) continue
    const i = Number(parts[0]), g = Number(parts[1])
    if (parts[0].trim() && parts[1].trim() && Number.isFinite(i) && Number.isFinite(g)) rows.push([i, g])
  }
  return cleanPoints(rows)
}

/**
 * Some charts print 0 for the last marks, past where the tank is full (a striker plate: "full at 95.750"). Those lines
 * are not part of the tank: the chart stops at the last line before the gallons fall to 0.
 */
export function dropTopZeros(points: ChartPoint[]): ChartPoint[] {
  for (let k = 1; k < points.length; k++) if (points[k][1] === 0 && points[k - 1][1] > 0) return points.slice(0, k)
  return points
}

/** What came back, checked field by field. The streamed JSON is only trusted after this. */
export function chartsFromModel(parsed: unknown): ChartRead[] {
  const list = (parsed as { charts?: unknown } | null)?.charts
  if (!Array.isArray(list)) return []
  return list.slice(0, MAX_CHARTS_PER_FILE).map((c): ChartRead => {
    const r = (c ?? {}) as Record<string, unknown>
    const points = dropTopZeros(tableFromModel(r.table))
    const last = points[points.length - 1]
    const page = typeof r.page === 'number' && Number.isInteger(r.page) && r.page > 0 && r.page < 2000 ? r.page : null
    return {
      title: (typeof r.title === 'string' ? r.title.trim().slice(0, 120) : '') || 'Tank chart',
      manufacturer: typeof r.manufacturer === 'string' && r.manufacturer.trim() ? r.manufacturer.trim().slice(0, 80) : null,
      // The table is the tank: its last line is the actual capacity and the inside diameter. The heading's round
      // number (12,000 gallon, 10 ft) is kept as the nominal size.
      capacity_gallons: last ? last[1] : num(r.capacity_gallons),
      nominal_gallons: num(r.capacity_gallons),
      diameter_in: last ? last[0] : num(r.diameter_in),
      length_in: num(r.length_in), page, points,
    }
  }).filter(c => c.points.length > 0 || c.capacity_gallons !== null)
}

/** `outOfCredit`: the Anthropic account is empty; the chart is put back to wait instead of being marked failed. */
export class ChartReadError extends Error {
  constructor(message: string, readonly outOfCredit = false) { super(message) }
}

export async function readTankChart(file: Buffer, name: string, meta?: { companyId?: string | null; ref?: string | null }): Promise<ChartRead[]> {
  if (!process.env.ANTHROPIC_API_KEY) throw new ChartReadError('Chart reading is not set up here (ANTHROPIC_API_KEY missing). Fill in the gallons and diameter by hand.')
  let block: Anthropic.Beta.BetaContentBlockParam
  if (file.subarray(0, 5).toString() === '%PDF-') {
    block = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.toString('base64') } }
  } else {
    // Phone photos: straighten, shrink to what the reader needs, and re-save as JPEG (also turns HEIC into something readable).
    const sharp = (await import('sharp')).default
    let jpg: Buffer
    try { jpg = await sharp(file).rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer() }
    catch { throw new ChartReadError(`${name} is not a PDF or a picture this can read.`) }
    block = { type: 'image', source: { type: 'base64', media_type: sniffImage(jpg) ?? 'image/jpeg', data: jpg.toString('base64') } }
  }

  const client = new Anthropic()
  let msg: Anthropic.Beta.BetaMessage
  try {
    // Streamed: a chart book is a long answer, and a long answer in one piece runs into the request timeout.
    msg = await client.beta.messages.stream({
      model: MODEL, max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: [{ model: FALLBACK_MODEL }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: [block, { type: 'text', text: `File name: ${name.slice(0, 120)}\n\nTranscribe the tank chart or charts in this file.` }] }],
    }).finalMessage()
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new ChartReadError('The chart reader is busy. Try "Read the chart" again in a minute.')
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)) {
      await noteOutOfCredit('tank chart reader')
      throw new ChartReadError('The chart reader is out of credit. It will be read once credit is added; the chart can be filled in by hand meanwhile.', true)
    }
    if (e instanceof Anthropic.BadRequestError) throw new ChartReadError(`The reader could not take this file (${e.message.slice(0, 160)}). A PDF over 100 pages or 30 MB has to be split first.`)
    if (e instanceof Anthropic.APIError) throw new ChartReadError(`The chart reader had a problem (${e.status ?? 'network'}). Try again.`)
    throw e
  }
  await logClaudeUsage({ feature: 'tank_chart', model: msg.model, usage: msg.usage, companyId: meta?.companyId, ref: meta?.ref })
  if (msg.stop_reason === 'refusal') throw new ChartReadError('The reader would not read this file. Fill in the chart by hand.')
  if (msg.stop_reason === 'max_tokens') throw new ChartReadError('This file has more chart than can be read in one go. Split it into one tank size per file and upload those.')
  const text = msg.content.flatMap(b => b.type === 'text' ? [b.text] : []).join('')
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { throw new ChartReadError('The reader answered in a form that could not be used. Try again.') }
  return chartsFromModel(parsed)
}

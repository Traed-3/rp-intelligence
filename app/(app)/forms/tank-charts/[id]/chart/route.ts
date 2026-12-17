import { NextRequest, NextResponse } from 'next/server'
import { PDFDocument } from 'pdf-lib'
import { TANK_CHART_BUCKET, TANK_CHART_TABLE, chartPages } from '@/lib/tank-charts'
import { renderChartSheet, chartSheetFileName } from '@/lib/tank-chart-sheet-pdf'
import { chartForRequest, pdfHeaders } from '../../chart-access'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * GET /forms/tank-charts/[id]/chart — the tank chart itself, for the tech to look at or print.
 * A PDF comes back cut down to THIS chart's pages (a file can hold several charts, or a cover email in front of one).
 * A picture goes to its signed address. A file that is not a picture of the chart (file_is_chart false), or no file,
 * gives the chart sheet drawn from the table. ?download=1 saves it.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const got = await chartForRequest(id)
  if (got instanceof NextResponse) return got
  const { row, admin } = got
  const download = !!request.nextUrl.searchParams.get('download')
  const sheet = async () => new NextResponse(new Uint8Array(await renderChartSheet(row)), { headers: pdfHeaders(chartSheetFileName(row), download) })

  if (!row.file_path || row.file_is_chart === false) {
    if ((row.points ?? []).length) return sheet()
    return NextResponse.redirect(new URL(`/forms/tank-charts/${id}`, request.url))
  }
  const signed = async (hash = '') => {
    const { data } = await admin.storage.from(TANK_CHART_BUCKET).createSignedUrl(row.file_path!, 60 * 10, download ? { download: row.file_name ?? true } : undefined)
    return data ? NextResponse.redirect(data.signedUrl + hash) : NextResponse.json({ error: 'Could not open the file' }, { status: 500 })
  }
  if (!/\.pdf$/i.test(row.file_path)) return signed()

  const { data: blob, error } = await admin.storage.from(TANK_CHART_BUCKET).download(row.file_path)
  if (error || !blob) return signed()
  const bytes = new Uint8Array(await blob.arrayBuffer())
  try {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true })
    const { data: others } = await admin.from(TANK_CHART_TABLE).select('page').eq('company_id', row.company_id).eq('file_path', row.file_path).neq('id', id)
    const pages = chartPages(row.page, (others ?? []).map(o => o.page as number | null), src.getPageCount())
    const name = row.file_name ?? chartSheetFileName(row)
    if (pages.length === src.getPageCount()) return new NextResponse(bytes, { headers: pdfHeaders(name, download) })
    const out = await PDFDocument.create()
    for (const p of await out.copyPages(src, pages)) out.addPage(p)
    out.setTitle(row.title)
    const range = pages.length > 1 ? `pages ${pages[0] + 1}-${pages[pages.length - 1] + 1}` : `page ${pages[0] + 1}`
    return new NextResponse(new Uint8Array(await out.save()), { headers: pdfHeaders(name.replace(/\.pdf$/i, '') + ` (${range}).pdf`, download) })
  } catch {
    // A PDF pdf-lib cannot take apart: the whole file, opened at the chart's page where the viewer allows it.
    return signed(row.page && row.page > 1 ? `#page=${row.page}` : '')
  }
}

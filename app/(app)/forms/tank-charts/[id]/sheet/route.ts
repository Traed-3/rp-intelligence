import { NextRequest, NextResponse } from 'next/server'
import { renderChartSheet, chartSheetFileName } from '@/lib/tank-chart-sheet-pdf'
import { chartForRequest, pdfHeaders } from '../../chart-access'

export const runtime = 'nodejs'
export const maxDuration = 60

/** GET /forms/tank-charts/[id]/sheet — the printable chart sheet drawn from the table on file. ?download=1 saves it. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const got = await chartForRequest(id)
  if (got instanceof NextResponse) return got
  const pdf = await renderChartSheet(got.row)
  return new NextResponse(new Uint8Array(pdf), { headers: pdfHeaders(chartSheetFileName(got.row), !!request.nextUrl.searchParams.get('download')) })
}

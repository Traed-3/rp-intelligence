'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { sendTrainingCertificateNow } from '@/app/(app)/training/actions'

/**
 * On Training records, under a completed course: open the certificate, see where and when it was emailed, and send it
 * to the Construction Department (again).
 */
export function CertificateSend({ recordId, href, sentAt, error }: { recordId: string; href: string; sentAt: string | null; error: string | null }) {
  const router = useRouter()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="mt-1.5 text-xs" data-certificate>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-blue-700 hover:underline">Certificate</a>
        <button type="button" disabled={pending} className="rounded border border-gray-300 bg-white px-2 py-0.5 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          onClick={() => { setMsg(null); start(async () => { const r = await sendTrainingCertificateNow(recordId); setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: 'Sent to econstruction' }); if (!r.error) router.refresh() }) }}>
          {pending ? 'Sending…' : sentAt ? 'Send again' : 'Send to econstruction'}
        </button>
      </div>
      {msg ? <p className={msg.ok ? 'text-green-700 mt-1' : 'text-red-600 mt-1'}>{msg.text}</p>
        : sentAt ? <p className="text-gray-500 mt-1">Emailed to econstruction {sentAt}</p>
        : error ? <p className="text-red-600 mt-1">Email did not go: {error}</p>
        : <p className="text-gray-500 mt-1">Not emailed yet</p>}
    </div>
  )
}

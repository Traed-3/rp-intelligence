'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { CSI_PATH, type CsiPhoto } from '@/lib/customer-supplied'
import type { CsiResult } from '@/app/(app)/inventory/customer-supplied/actions'

/** Phone photos are shrunk before they upload (same as the field forms), then re-saved as JPEG on the server. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.82))
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch { return file }
}

export function CsiPhotos({ itemId, photos, canWrite, add, remove }: {
  itemId: string; photos: CsiPhoto[]; canWrite: boolean
  add: (fd: FormData) => Promise<CsiResult>; remove: (photoId: string) => Promise<CsiResult>
}) {
  const router = useRouter()
  const pick = useRef<HTMLInputElement>(null)
  const [busy, startBusy] = useTransition()
  const [err, setErr] = useState<string | null>(null)

  function upload(files: FileList | null) {
    if (!files?.length) return
    setErr(null)
    startBusy(async () => {
      // A few at a time so each request stays under the 4 MB server-action limit.
      const list = [...files]
      for (let i = 0; i < list.length; i += 3) {
        const fd = new FormData()
        for (const f of await Promise.all(list.slice(i, i + 3).map(shrink))) fd.append('photos', f)
        const r = await add(fd)
        if (r?.error) { setErr(r.error); break }
      }
      if (pick.current) pick.current.value = ''
      router.refresh()
    })
  }

  return (
    <div className="space-y-3">
      {err && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      {photos.length === 0 ? (
        <p className="text-sm text-muted-foreground">No photos yet. Take one of the serial plate, the packing slip or BOL, and any damage.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {photos.map(p => (
            <div key={p.id} className="relative">
              <a href={`${CSI_PATH}/${itemId}/photo/${p.id}`} target="_blank" rel="noopener noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${CSI_PATH}/${itemId}/photo/${p.id}`} alt={p.name} className="aspect-square w-full rounded-lg border border-hairline object-cover" loading="lazy" />
              </a>
              <div className="mt-1 truncate text-[11px] text-muted-foreground">{p.by ?? ''}{p.at ? ` · ${new Date(p.at).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })}` : ''}</div>
              {canWrite && (
                <button type="button" aria-label="Remove photo" disabled={busy}
                  onClick={() => { if (confirm('Remove this photo?')) startBusy(async () => { await remove(p.id); router.refresh() }) }}
                  className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"><X className="h-3.5 w-3.5" /></button>
              )}
            </div>
          ))}
        </div>
      )}
      {canWrite && (
        <div>
          <input ref={pick} type="file" accept="image/*" multiple className="hidden" onChange={e => upload(e.target.files)} />
          <button type="button" disabled={busy} onClick={() => pick.current?.click()} className={buttonVariants({ variant: 'outline' })}>{busy ? 'Uploading…' : 'Add photos'}</button>
        </div>
      )}
    </div>
  )
}

/** Delete button for a row logged by mistake (office only; asks first, no Undo). */
export function CsiDelete({ remove }: { remove: () => Promise<CsiResult> }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" disabled={busy} className={buttonVariants({ variant: 'destructive', size: 'sm' })}
        onClick={() => {
          if (!confirm('Delete this item from the log? Its photos and history go too. There is no undo.')) return
          start(async () => {
            const r = await remove()
            if (r?.error) setErr(r.error)
            else router.push(CSI_PATH)
          })
        }}>{busy ? 'Deleting…' : 'Delete'}</button>
      {err && <span className="text-xs text-red-600">{err}</span>}
    </span>
  )
}

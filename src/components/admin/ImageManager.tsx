'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

type Img = { id: string; url: string; caption: string | null }

// Shrinks a phone photo to at most 1600 px (JPEG) before upload, so it stays small and fast.
async function downscale(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Could not process that picture'))), 'image/jpeg', 0.85))
}

export function ImageManager({ ownerType, ownerId, label }: { ownerType: 'project' | 'contract'; ownerId: string; label: string }) {
  const [images, setImages] = useState<Img[]>([])
  const [busy, setBusy] = useState(false)
  const [caption, setCaption] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/housing/images?ownerType=${ownerType}&ownerId=${ownerId}`)
    if (res.ok) setImages((await res.json()).images)
  }, [ownerType, ownerId])
  useEffect(() => { load() }, [load])

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return
    setBusy(true)
    try {
      for (const f of Array.from(files)) {
        let blob: Blob
        try { blob = await downscale(f) } catch { throw new Error('Use a JPEG, PNG or WebP picture') }
        const form = new FormData()
        form.set('file', new File([blob], 'picture.jpg', { type: 'image/jpeg' }))
        form.set('ownerType', ownerType); form.set('ownerId', ownerId); form.set('caption', caption)
        const res = await fetch('/api/admin/housing/images', { method: 'POST', body: form })
        const d = await res.json()
        if (!res.ok) throw new Error(d.error || 'Upload failed')
      }
      setCaption(''); toast.success('Picture uploaded'); await load()
    } catch (e: any) { toast.error(e.message) } finally { setBusy(false); if (input.current) input.current.value = '' }
  }

  async function remove(id: string) {
    if (!confirm('Delete this picture?')) return
    const res = await fetch(`/api/admin/housing/images/${id}`, { method: 'DELETE' })
    if (res.ok) { toast.success('Deleted'); await load() } else toast.error('Could not delete')
  }

  return (
    <Card className="dark:bg-[#11241b] dark:border-[#1f3a2c] border-gold"><CardContent className="p-4 space-y-3">
      <h2 className="font-bold text-ink dark:text-white">Pictures for {label}</h2>
      <div className="flex flex-wrap gap-2 items-center">
        <input className="h-9 flex-1 min-w-[10rem] rounded-lg border border-border bg-white dark:bg-[#0f1d16] dark:border-[#1f3a2c] dark:text-white px-3 text-sm" placeholder="Caption (optional)" value={caption} onChange={e => setCaption(e.target.value)} />
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={e => upload(e.target.files)} />
        <Button disabled={busy || images.length >= 8} onClick={() => input.current?.click()}>{busy ? 'Uploading…' : 'Add pictures'}</Button>
      </div>
      <p className="text-[11px] text-muted dark:text-[#c0d0c4]">Up to 8 pictures. Photos are shrunk automatically before upload. Anyone with the link can view a picture, so do not upload anything private.</p>
      {images.length === 0 && <p className="text-sm text-muted">No pictures yet.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {images.map(i => (
          <div key={i.id} className="relative rounded-lg overflow-hidden border border-border dark:border-[#1f3a2c]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.url} alt={i.caption ?? ''} className="w-full h-28 object-cover" />
            <button onClick={() => remove(i.id)} className="absolute top-1 right-1 bg-black/70 text-white text-[11px] rounded px-1.5 py-0.5">Delete</button>
            {i.caption && <p className="text-[11px] px-1.5 py-1 text-ink dark:text-white truncate">{i.caption}</p>}
          </div>
        ))}
      </div>
    </CardContent></Card>
  )
}

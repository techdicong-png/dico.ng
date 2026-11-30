import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { getSession } from '@/lib/voucher-auth'
import { detectImage, MAX_IMAGE_BYTES, MAX_IMAGES_PER_OWNER } from '@/lib/images'

const BUCKET = 'housing-images'
const owner = z.object({ ownerType: z.enum(['project', 'contract']), ownerId: z.string().uuid() })

async function admin(req: Request) { const s = await getSession(req); return s && s.role === 'admin' ? s : null }

export async function GET(req: Request) {
  if (!(await admin(req))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const sp = new URL(req.url).searchParams
  const o = owner.safeParse({ ownerType: sp.get('ownerType'), ownerId: sp.get('ownerId') })
  if (!o.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { data } = await supabaseAdmin.from('housing_images').select('id, url, caption, position')
    .eq('owner_type', o.data.ownerType).eq('owner_id', o.data.ownerId).order('position')
  return NextResponse.json({ images: data ?? [] })
}

// Upload one picture for a project or a contract (multipart form: file, ownerType, ownerId, caption).
export async function POST(req: Request) {
  if (!(await admin(req))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const form = await req.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: 'Invalid upload' }, { status: 400 })
  const o = owner.safeParse({ ownerType: form.get('ownerType'), ownerId: form.get('ownerId') })
  const file = form.get('file')
  if (!o.success || !(file instanceof File)) return NextResponse.json({ error: 'Choose a picture to upload' }, { status: 400 })
  if (file.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: 'That picture is larger than 4 MB' }, { status: 400 })

  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = detectImage(bytes)
  if (!kind) return NextResponse.json({ error: 'Only JPEG, PNG or WebP pictures can be uploaded' }, { status: 400 })

  const table = o.data.ownerType === 'project' ? 'housing_projects' : 'housing_contracts'
  const { data: exists } = await supabaseAdmin.from(table).select('id').eq('id', o.data.ownerId).maybeSingle()
  if (!exists) return NextResponse.json({ error: 'Save the ' + o.data.ownerType + ' first, then add pictures' }, { status: 404 })

  const { count } = await supabaseAdmin.from('housing_images').select('id', { count: 'exact', head: true }).eq('owner_type', o.data.ownerType).eq('owner_id', o.data.ownerId)
  if ((count ?? 0) >= MAX_IMAGES_PER_OWNER) return NextResponse.json({ error: `A maximum of ${MAX_IMAGES_PER_OWNER} pictures is allowed. Delete one first.` }, { status: 400 })

  const path = `${o.data.ownerType}/${o.data.ownerId}/${randomUUID()}.${kind.ext}`
  const up = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: kind.mime, upsert: false })
  if (up.error) return NextResponse.json({ error: 'Could not store the picture. Has migration 019 been run (the housing-images bucket)?' }, { status: 500 })
  const url = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl

  const caption = String(form.get('caption') ?? '').trim().slice(0, 200) || null
  const { data, error } = await supabaseAdmin.from('housing_images')
    .insert({ owner_type: o.data.ownerType, owner_id: o.data.ownerId, path, url, caption, position: count ?? 0 }).select('id, url, caption, position').single()
  if (error) { await supabaseAdmin.storage.from(BUCKET).remove([path]); return NextResponse.json({ error: 'Could not save the picture' }, { status: 500 }) }
  return NextResponse.json({ success: true, image: data })
}

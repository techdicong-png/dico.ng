import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getSession } from '@/lib/voucher-auth'

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const s = await getSession(req)
  if (!s || s.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const { data: img } = await supabaseAdmin.from('housing_images').select('path').eq('id', id).maybeSingle()
  if (!img) return NextResponse.json({ error: 'Picture not found' }, { status: 404 })
  await supabaseAdmin.storage.from('housing-images').remove([img.path])
  const { error } = await supabaseAdmin.from('housing_images').delete().eq('id', id)
  if (error) return NextResponse.json({ error: 'Could not delete the picture' }, { status: 500 })
  return NextResponse.json({ success: true })
}

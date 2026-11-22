import { NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { rpcError } from '@/lib/voucher-auth'
import { housingGate, housingToken } from '@/lib/housing'

const schema = z.object({ note: z.string().trim().min(5).max(2000), proofUrl: z.string().max(500).optional() })

// The contractor submits the work they completed for a milestone.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await housingGate(req); if (blocked) return blocked
  const token = await housingToken()
  if (!token) return NextResponse.json({ error: 'Redeem a voucher first.', locked: true }, { status: 402 })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Describe the work you completed (at least a sentence)' }, { status: 400 })
  if (parsed.data.proofUrl && !/^https?:\/\//i.test(parsed.data.proofUrl)) return NextResponse.json({ error: 'The photo or document link must start with http:// or https://' }, { status: 400 })
  const { data, error } = await supabaseAdmin.rpc('submit_milestone', { p_token: token, p_milestone_id: id, p_note: parsed.data.note, p_proof: parsed.data.proofUrl ?? null })
  if (error) return NextResponse.json({ error: rpcError(error.message) === 'Request failed' ? error.message : rpcError(error.message) }, { status: 400 })
  return NextResponse.json({ success: true, status: data.status })
}

import { NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { getSession, rpcError } from '@/lib/voucher-auth'

const schema = z.object({
  action: z.enum(['approve', 'rework', 'pay']),
  deduction: z.number().int().min(0).max(100_000_000_000).optional(),
  reason: z.string().max(500).optional(),
  note: z.string().max(2000).optional(),
  reference: z.string().max(100).optional(),
})

// Admin approves a submitted milestone (with any deduction and reason), sends it back, or records the payment to the contractor.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const s = await getSession(req)
  if (!s || s.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Check the amounts' }, { status: 400 })
  const d = parsed.data

  const { data, error } = d.action === 'pay'
    ? await supabaseAdmin.rpc('record_milestone_payment', { p_milestone_id: id, p_admin: s.userId, p_reference: d.reference ?? '' })
    : await supabaseAdmin.rpc('review_milestone', { p_milestone_id: id, p_admin: s.userId, p_approve: d.action === 'approve', p_deduction: d.deduction ?? 0, p_reason: d.reason ?? '', p_note: d.note ?? '' })
  if (error) return NextResponse.json({ error: rpcError(error.message) === 'Request failed' ? error.message : rpcError(error.message) }, { status: 400 })
  return NextResponse.json({ success: true, status: data.status })
}

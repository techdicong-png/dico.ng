import { NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { getSession, rpcError } from '@/lib/voucher-auth'

const schema = z.object({ action: z.enum(['confirm', 'reject', 'preparing', 'dispatched', 'delivered']) })

// The merchant confirms the contractor's payment reached them, or moves the delivery along.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getSession(req)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  const { data: owns } = await supabaseAdmin.rpc('merchant_owns_order', { p_order_id: id, p_user: session.userId })
  if (!owns) return NextResponse.json({ error: 'This order is not yours' }, { status: 403 })

  const a = parsed.data.action
  const { data, error } = a === 'confirm'
    ? await supabaseAdmin.rpc('confirm_contract_order', { p_order_id: id, p_admin: session.userId })
    : a === 'reject'
      ? await supabaseAdmin.rpc('reject_contract_order', { p_order_id: id })
      : await supabaseAdmin.rpc('set_delivery_status', { p_order_id: id, p_status: a })
  if (error) return NextResponse.json({ error: rpcError(error.message) === 'Request failed' ? error.message : rpcError(error.message) }, { status: 400 })
  return NextResponse.json({ success: true, status: data.status, delivery_status: data.delivery_status })
}

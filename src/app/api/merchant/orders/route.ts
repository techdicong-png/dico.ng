import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getSession } from '@/lib/voucher-auth'
import { getMyMerchant } from '@/lib/merchant'

export async function GET(req: Request) {
  const session = await getSession(req)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const m = await getMyMerchant(session.userId)
  if (!m) return NextResponse.json({ error: 'You are not registered as a merchant' }, { status: 403 })

  await supabaseAdmin.rpc('release_expired_contract_orders')
  const { data, error } = await supabaseAdmin
    .from('contract_orders')
    .select('id, ref, status, delivery_status, materials_cost, logistics_fee, delivery_fee, total_cost, created_at, paid_claimed_at, confirmed_at, contract_id, service_access:access_id(phone), housing_contracts(code, title)')
    .eq('merchant_id', m.id).order('created_at', { ascending: false }).limit(100)
  if (error) return NextResponse.json({ error: 'Failed to load orders' }, { status: 500 })

  // what each order's contract needs (so the merchant can prepare the materials)
  const ids = [...new Set((data ?? []).map((o: any) => o.contract_id))]
  const items: Record<string, { name: string; unit: string; quantity: number }[]> = {}
  if (ids.length) {
    const { data: cm } = await supabaseAdmin.from('contract_materials').select('contract_id, quantity, materials(name, unit)').in('contract_id', ids)
    for (const r of cm ?? []) { const x: any = Array.isArray((r as any).materials) ? (r as any).materials[0] : (r as any).materials; (items[(r as any).contract_id] = items[(r as any).contract_id] ?? []).push({ name: x?.name, unit: x?.unit, quantity: Number((r as any).quantity) }) }
  }
  const one = (x: any) => (Array.isArray(x) ? x[0] : x)
  return NextResponse.json({
    orders: (data ?? []).map((o: any) => ({
      id: o.id, ref: o.ref, status: o.status, delivery_status: o.delivery_status, materials_cost: o.materials_cost, logistics_fee: o.logistics_fee, delivery_fee: o.delivery_fee,
      total_cost: o.total_cost, created_at: o.created_at, paid_claimed_at: o.paid_claimed_at, confirmed_at: o.confirmed_at,
      contractor_phone: one(o.service_access)?.phone ?? null, contract: one(o.housing_contracts) ?? null, items: items[o.contract_id] ?? [],
    })),
  })
}

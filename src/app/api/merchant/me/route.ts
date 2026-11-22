import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getSession } from '@/lib/voucher-auth'
import { getMyMerchant } from '@/lib/merchant'

// The merchant's own profile, price list and sales summary.
export async function GET(req: Request) {
  const session = await getSession(req)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const m = await getMyMerchant(session.userId)
  if (!m) return NextResponse.json({ error: 'You are not registered as a merchant' }, { status: 403 })

  const { data: prices } = await supabaseAdmin.from('merchant_prices').select('unit_price, materials(name, unit)').eq('merchant_id', m.id)
  const priced = new Set((prices ?? []).map((p: any) => (Array.isArray(p.materials) ? p.materials[0] : p.materials)?.name))
  // materials used by published contracts that this merchant does not price yet
  const { data: used } = await supabaseAdmin
    .from('contract_materials').select('materials(name, unit), housing_contracts!inner(is_published)').eq('housing_contracts.is_published', true)
  const missing = new Set<string>()
  for (const u of used ?? []) { const x: any = Array.isArray((u as any).materials) ? (u as any).materials[0] : (u as any).materials; if (x?.name && !priced.has(x.name)) missing.add(x.name) }

  const { data: orders } = await supabaseAdmin.from('contract_orders').select('status, total_cost').eq('merchant_id', m.id)
  const stats = { awaiting: 0, open: 0, paid: 0, sales: 0 }
  for (const o of orders ?? []) {
    if (o.status === 'awaiting_confirmation') stats.awaiting++
    if (['pending_payment', 'awaiting_confirmation'].includes(o.status)) stats.open++
    if (['paid', 'supplied'].includes(o.status)) { stats.paid++; stats.sales += o.total_cost }
  }
  return NextResponse.json({
    merchant: m,
    prices: (prices ?? []).map((p: any) => { const x = Array.isArray(p.materials) ? p.materials[0] : p.materials; return { name: x?.name, unit: x?.unit, unit_price: p.unit_price } }).sort((a, b) => String(a.name).localeCompare(String(b.name))),
    unpriced: [...missing].sort(), stats,
  })
}

import { NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'
import { getSession, rpcError } from '@/lib/voucher-auth'

const schema = z.object({ logisticsFee: z.number().int().min(0).max(1_000_000_000), deliveryPercent: z.number().min(0).max(100), pricesText: z.string().max(20000) })

// One price per line:  material, unit price
function parsePrices(text: string) {
  const out: { name: string; unit_price: number }[] = []
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim(); if (!line) continue
    const idx = line.lastIndexOf(',')
    const name = line.slice(0, idx).trim(); const price = Number(line.slice(idx + 1).replace(/[^\d.]/g, ''))
    if (idx < 1 || !name || !(price > 0)) throw new Error(`Prices, line ${i + 1}: use  material, price  (for example: Cement, 9000)`)
    out.push({ name, unit_price: Math.round(price) })
  }
  return out
}

// A merchant keeps their own prices and fees. New prices apply to new carts; orders already placed keep their figures.
export async function POST(req: Request) {
  const session = await getSession(req)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Check the fees' }, { status: 400 })
  let prices
  try { prices = parsePrices(parsed.data.pricesText) } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }) }
  const { error } = await supabaseAdmin.rpc('save_merchant_prices', {
    p_user: session.userId, p_logistics: parsed.data.logisticsFee, p_delivery: parsed.data.deliveryPercent, p_prices: prices,
  })
  if (error) return NextResponse.json({ error: rpcError(error.message) === 'Request failed' ? error.message : rpcError(error.message) }, { status: 400 })
  return NextResponse.json({ success: true })
}

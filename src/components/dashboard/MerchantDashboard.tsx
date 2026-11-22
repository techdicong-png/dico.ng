'use client'

import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'

type Me = {
  merchant: { id: string; name: string; state: string; phone: string | null; bank_name: string | null; account_number: string | null; account_name: string | null; logistics_fee: number; delivery_percent: number }
  prices: { name: string; unit: string; unit_price: number }[]
  unpriced: string[]
  stats: { awaiting: number; open: number; paid: number; sales: number }
}
type Order = {
  id: string; ref: string; status: string; delivery_status: string; materials_cost: number; logistics_fee: number; delivery_fee: number; total_cost: number
  created_at: string; contractor_phone: string | null; contract: { code: string; title: string } | null; items: { name: string; unit: string; quantity: number }[]
}

const field = 'h-9 w-full rounded-lg border border-border bg-white dark:bg-[#0f1d16] dark:border-[#1f3a2c] dark:text-white px-3 text-sm outline-none focus:border-gold'
const box = 'dark:bg-[#11241b] dark:border-[#1f3a2c]'
const naira = (n: number) => '₦' + Number(n).toLocaleString()
const STEPS = ['not_started', 'preparing', 'dispatched', 'delivered', 'confirmed']
const STATUS: Record<string, string> = {
  pending_payment: 'Not paid yet', awaiting_confirmation: 'Contractor says paid', paid: 'Paid', supplied: 'Delivered', cancelled: 'Cancelled', expired: 'Expired', rejected: 'Rejected',
}

export function MerchantDashboard() {
  const [tab, setTab] = useState<'orders' | 'prices' | 'account'>('orders')
  const [me, setMe] = useState<Me | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [busy, setBusy] = useState(false)
  const [logistics, setLogistics] = useState('0')
  const [delivery, setDelivery] = useState('0')
  const [pricesText, setPricesText] = useState('')

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([fetch('/api/merchant/me'), fetch('/api/merchant/orders')])
    if (a.ok) {
      const d: Me = await a.json(); setMe(d)
      setLogistics(String(d.merchant.logistics_fee)); setDelivery(String(d.merchant.delivery_percent))
      setPricesText(d.prices.map(p => `${p.name}, ${p.unit_price}`).join('\n'))
    }
    if (b.ok) setOrders((await b.json()).orders)
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => { const id = setInterval(() => { fetch('/api/merchant/orders').then(r => r.ok ? r.json() : null).then(d => d && setOrders(d.orders)) }, 20000); return () => clearInterval(id) }, [])

  async function act(o: Order, action: 'confirm' | 'reject' | 'preparing' | 'dispatched' | 'delivered') {
    const q = action === 'confirm' ? `Confirm that ${naira(o.total_cost)} for ${o.ref} has reached your account? The contractor's order will then be confirmed.`
      : action === 'reject' ? `Mark ${o.ref} as NOT paid? The contractor will be told the payment was not found.` : `Mark ${o.ref} as ${action}?`
    if (!confirm(q)) return
    setBusy(true)
    try {
      const res = await fetch(`/api/merchant/orders/${o.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Failed')
      toast.success(action === 'confirm' ? 'Payment confirmed' : action === 'reject' ? 'Marked as not paid' : `Marked as ${action}`)
      await load()
    } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }

  async function savePrices(e: React.FormEvent) {
    e.preventDefault(); setBusy(true)
    try {
      const res = await fetch('/api/merchant/prices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ logisticsFee: parseInt(logistics, 10) || 0, deliveryPercent: parseFloat(delivery) || 0, pricesText }) })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Failed')
      toast.success('Prices and fees saved. They apply to new carts.'); await load()
    } catch (err: any) { toast.error(err.message) } finally { setBusy(false) }
  }

  if (!me) return <p className="text-sm text-muted">Loading...</p>
  const m = me.merchant

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[['Waiting for you', String(me.stats.awaiting)], ['Open orders', String(me.stats.open)], ['Paid orders', String(me.stats.paid)], ['Sales (paid)', naira(me.stats.sales)]].map(([l, v]) => (
          <Card key={l} className={box}><CardContent className="p-4"><p className="text-[10px] uppercase tracking-wide text-muted">{l}</p><p className="text-lg font-bold text-ink dark:text-white">{v}</p></CardContent></Card>
        ))}
      </div>

      <div className="flex gap-2">
        {([['orders', 'Orders'], ['prices', 'Prices & fees'], ['account', 'Account']] as const).map(([k, l]) => (
          <Button key={k} size="sm" variant={tab === k ? 'default' : 'outline'} onClick={() => setTab(k)}>{l}</Button>
        ))}
      </div>

      {tab === 'orders' && (
        <div className="space-y-3">
          {orders.length === 0 && <p className="text-sm text-muted py-8 text-center">No orders yet. Contractors choose you in their cart.</p>}
          {orders.map(o => {
            const rank = STEPS.indexOf(o.delivery_status)
            return (
              <Card key={o.id} className={`${box} ${o.status === 'awaiting_confirmation' ? 'border-gold' : ''}`}><CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink dark:text-white">{o.contract?.code} · {o.contract?.title}</p>
                    <p className="text-xs text-muted">{o.ref} · {new Date(o.created_at).toLocaleString()} · contractor {o.contractor_phone ? <a className="underline" href={`tel:${o.contractor_phone}`}>{o.contractor_phone}</a> : '—'}</p>
                  </div>
                  <Badge variant={o.status === 'awaiting_confirmation' ? 'default' : 'secondary'}>{STATUS[o.status] ?? o.status}</Badge>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  {[['Materials', o.materials_cost], ['Logistics', o.logistics_fee], ['Delivery', o.delivery_fee], ['To receive', o.total_cost]].map(([l, v]) => (
                    <div key={String(l)} className="rounded-lg bg-black/5 dark:bg-[#0f1d16] py-1.5"><p className="text-[10px] uppercase tracking-wide text-muted">{l}</p><p className="font-semibold text-ink dark:text-white">{naira(Number(v))}</p></div>
                  ))}
                </div>
                <details className="text-xs text-muted">
                  <summary className="cursor-pointer">Materials to supply ({o.items.length})</summary>
                  <ul className="mt-1 space-y-0.5">{o.items.map(i => <li key={i.name}>{i.name}: {i.quantity.toLocaleString()} {i.unit}</li>)}</ul>
                </details>

                {['pending_payment', 'awaiting_confirmation'].includes(o.status) && (
                  <div className="space-y-1">
                    <p className="text-xs text-ink dark:text-white">Check your account for {naira(o.total_cost)} with the reference {o.ref}. Confirm only when the money has arrived.</p>
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy} onClick={() => act(o, 'confirm')}>Payment received</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => act(o, 'reject')}>Not received</Button>
                    </div>
                  </div>
                )}
                {['paid', 'supplied'].includes(o.status) && (
                  <div className="space-y-2">
                    <div className="flex gap-1">
                      {(['preparing', 'dispatched', 'delivered', 'confirmed'] as const).map((s, i) => (
                        <div key={s} className={`flex-1 text-center text-[10px] font-semibold rounded py-1 ${rank >= i + 1 ? 'bg-forest text-white' : 'bg-black/5 dark:bg-[#0f1d16] text-muted'}`}>{s === 'confirmed' ? 'received' : s}</div>
                      ))}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      {(['preparing', 'dispatched', 'delivered'] as const).filter(s => STEPS.indexOf(s) > rank).map(s => (
                        <Button key={s} size="sm" variant={s === 'delivered' ? 'default' : 'outline'} disabled={busy} onClick={() => act(o, s)}>Mark {s}</Button>
                      ))}
                      {o.delivery_status === 'delivered' && <span className="text-xs text-muted self-center">Waiting for the contractor to confirm receipt.</span>}
                      {o.delivery_status === 'confirmed' && <span className="text-xs text-forest font-semibold self-center">The contractor confirmed receipt.</span>}
                    </div>
                  </div>
                )}
              </CardContent></Card>
            )
          })}
        </div>
      )}

      {tab === 'prices' && (
        <Card className={box}><CardContent className="p-4 space-y-3">
          <h2 className="font-bold text-ink dark:text-white">Your prices and fees</h2>
          <form onSubmit={savePrices} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-muted space-y-1 block">Logistics fee per order (₦)<input className={field} type="number" min={0} value={logistics} onChange={e => setLogistics(e.target.value)} /></label>
              <label className="text-xs text-muted space-y-1 block">Delivery charge (% of materials)<input className={field} type="number" min={0} max={100} step="0.01" value={delivery} onChange={e => setDelivery(e.target.value)} /></label>
            </div>
            <textarea className={`${field} h-48 py-2 font-mono`} placeholder={'One per line:  material, price\nCement, 9000\nSharp sand, 60000'} value={pricesText} onChange={e => setPricesText(e.target.value)} />
            {me.unpriced.length > 0 && (
              <p className="text-xs text-red-600">Not priced yet, so contractors cannot buy these contracts through you: {me.unpriced.join(', ')}.</p>
            )}
            <p className="text-[11px] text-muted dark:text-[#c0d0c4]">Saving replaces your price list with the lines above. New prices apply to new carts. Orders already placed keep the prices they were made at.</p>
            <Button type="submit" disabled={busy}>Save prices and fees</Button>
          </form>
        </CardContent></Card>
      )}

      {tab === 'account' && (
        <Card className={box}><CardContent className="p-4 space-y-2 text-sm text-ink dark:text-white">
          <h2 className="font-bold">Account</h2>
          <p>{m.name} · {m.state}{m.phone ? ` · ${m.phone}` : ''}</p>
          <p>Contractors pay to: <b>{m.account_name || '—'}</b>, {m.bank_name || '—'}, <span className="font-mono">{m.account_number || '—'}</span></p>
          <p className="text-xs text-muted dark:text-[#c0d0c4]">Bank details are set by DICO. Contact DICO to change them.</p>
        </CardContent></Card>
      )}
    </div>
  )
}

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyToken } from '@/lib/auth'
import { getMyMerchant } from '@/lib/merchant'
import { MerchantDashboard } from '@/components/dashboard/MerchantDashboard'

export default async function MerchantPage() {
  const token = (await cookies()).get('token')?.value
  if (!token) redirect('/login')
  const payload = await verifyToken(token)
  if (!payload) redirect('/login')

  const m = await getMyMerchant(payload.userId)
  if (!m) {
    return (
      <div className="max-w-md mx-auto text-center py-16">
        <h1 className="font-serif text-2xl font-black text-ink dark:text-white mb-2">Merchant dashboard</h1>
        <p className="text-sm text-muted dark:text-[#c0d0c4]">This area is for registered DICO building-material merchants. Ask DICO to link your login to your merchant account.</p>
      </div>
    )
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-black text-ink dark:text-white">{m.name}</h1>
        <p className="text-sm text-muted dark:text-[#c0d0c4]">DICO Merchant · {m.state}</p>
      </div>
      <MerchantDashboard />
    </div>
  )
}

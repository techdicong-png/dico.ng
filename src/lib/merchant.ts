import { supabaseAdmin } from '@/lib/supabase'

// The merchant record linked to this login, if any (admin links a merchant to a user's email).
export async function getMyMerchant(userId: string) {
  const { data } = await supabaseAdmin
    .from('merchants')
    .select('id, name, state, phone, bank_name, account_number, account_name, logistics_fee, delivery_percent, is_active')
    .eq('user_id', userId).maybeSingle()
  return data
}

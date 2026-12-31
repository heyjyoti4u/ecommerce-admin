import { requirePageAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'
import CampaignManager from '@/components/campaign-manager'
export const dynamic='force-dynamic'
export default async function CampaignsPage(){
  await requirePageAdmin()
  const db=getAdminSupabase()
  const [campaigns,products]=await Promise.all([
    db.from('look_campaigns').select('*').order('created_at',{ascending:false}),
    db.from('products').select('id,name,category,image,active').order('name'),
  ])
  if(products.error) throw new Error('Could not load products: '+products.error.message)
  return <div className="page-wrap"><div className="page-heading"><div><p className="eyebrow">MERCHANDISING</p><h1>Shop the look</h1><p className="muted">Photo or video blocks inside the collection page, with the products they feature.</p></div></div>
    {campaigns.error
      ? <div className="notice error">Campaigns are not set up yet. Run supabase/campaigns.sql (in the store repository) once in the Supabase SQL Editor. ({campaigns.error.message})</div>
      : <CampaignManager campaigns={campaigns.data??[]} products={(products.data??[]).filter(p=>p.active&&!p.id.startsWith('gift-'))}/>}
  </div>
}

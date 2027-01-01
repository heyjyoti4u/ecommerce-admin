import { requirePageAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'
import type { ReactNode } from 'react'
import { formatINR } from '@/lib/format'
import { Package, ShoppingCart, IndianRupee, Clock3, Boxes } from 'lucide-react'

export const dynamic='force-dynamic'
export default async function DashboardPage() {
  await requirePageAdmin()
  
  const db=getAdminSupabase()
  const [{count:products},{count:orders},{data:recent},{count:pending},{data:recentPaid},{count:lowStock}] = await Promise.all([
    db.from('products').select('id',{count:'exact',head:true}).eq('active',true),
    db.from('orders').select('id',{count:'exact',head:true}),
    db.from('orders').select('id,order_number,total,status,payment_status,payment_method,created_at,customer_profiles(full_name,email)').order('created_at',{ascending:false}).limit(8),
    db.from('orders').select('id',{count:'exact',head:true}).in('status',['confirmed','processing']),
    db.from('orders').select('total,payment_status,payment_method,status,created_at').gte('created_at',new Date(Date.now()-30*864e5).toISOString()).order('created_at',{ascending:false}).limit(1000),
    db.from('product_inventory').select('product_id',{count:'exact',head:true}).lte('stock_on_hand',3),
  ])
  // "Today" follows the India calendar day, not the server's clock.
  const day=(value:string|number)=>new Date(value).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})
  const sold=(recentPaid??[]).filter(o=>o.status!=='cancelled'&&(o.payment_status==='paid'||o.payment_method==='cod'))
  const sales=(keep:(created:string)=>boolean)=>sold.filter(o=>keep(o.created_at)).reduce((sum,o)=>sum+Number(o.total),0)
  const today=day(Date.now()),week=Date.now()-7*864e5
  return <div className="page-wrap"><div className="page-heading"><div><p className="eyebrow">OVERVIEW</p><h1>Store at a glance.</h1><p className="muted">Your daily operations, in one place.</p></div><span className="date-chip">{new Date().toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</span></div>
    <div className="metric-grid">
      <Metric title="Active products" value={String(products??0)} icon={<Package/>}/>
      <Metric title="Total orders" value={String(orders??0)} icon={<ShoppingCart/>}/>
      <Metric title="Awaiting action" value={String(pending??0)} icon={<Clock3/>}/>
      <Metric title="Sales today" value={formatINR(sales(created=>day(created)===today))} icon={<IndianRupee/>}/>
      <Metric title="Sales, last 7 days" value={formatINR(sales(created=>Date.parse(created)>=week))} icon={<IndianRupee/>}/>
      <Metric title="Sales, last 30 days" value={formatINR(sales(()=>true))} icon={<IndianRupee/>}/>
      <Metric title="Low-stock variants" value={String(lowStock??0)} icon={<Boxes/>}/>
    </div>
    <section className="panel"><div className="panel-head"><div><h2>Recent orders</h2><p>Latest customer activity</p></div><a className="text-link" href="/orders">View all orders →</a></div>
      <div className="table-scroll"><table className="cards"><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>
      {(recent??[]).map((o:any)=><tr key={o.id}><td className="card-title"><b>{o.order_number}</b></td><td data-label="Customer">{o.customer_profiles?.full_name??o.customer_profiles?.email??'Customer'}</td><td data-label="Date">{new Date(o.created_at).toLocaleDateString('en-IN')}</td><td data-label="Total">{formatINR(Number(o.total))}</td><td data-label="Payment"><span className="pill">{o.payment_status}</span></td><td data-label="Status"><span className="pill">{o.status}</span></td></tr>)}
      {!recent?.length&&<tr><td colSpan={6} className="empty">No orders yet.</td></tr>}</tbody></table></div>
    </section>
  </div>
}
function Metric({title,value,icon}:{title:string;value:string;icon:ReactNode}){return <section className="metric-card"><span>{icon}</span><p>{title}</p><strong>{value}</strong></section>}
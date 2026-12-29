import { requirePageAdmin } from '@/lib/auth'
import OrdersGrid from '@/components/orders-grid'
import { getAdminSupabase } from '@/lib/supabase/admin'
export const dynamic='force-dynamic'
export default async function OrdersPage(){
  const admin=await requirePageAdmin()
  const {data,error}=await getAdminSupabase().from('orders').select('id,customer_id,order_number,total,subtotal,shipping,status,payment_status,payment_method,cod_whatsapp_status,tracking_number,courier_partner,created_at,customer_profiles(full_name,email,phone,address,city,state,postal_code),order_items(product_name,unit_price,size,color,quantity,line_total)').order('created_at',{ascending:false}).limit(500);if(error)throw new Error(error.message);return <div className="page-wrap"><div className="page-heading"><div><p className="eyebrow">FULFILMENT</p><h1>Orders</h1><p className="muted">Update order stages and tracking. Send order confirmations, tracking updates or custom WhatsApp messages from the business number 8144850416.</p></div></div><OrdersGrid canManage={admin.role==='owner'||admin.role==='admin'} initialOrders={data??[]}/></div>}
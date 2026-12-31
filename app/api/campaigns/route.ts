import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { getAdminSupabase } from '@/lib/supabase/admin'

const collections=['Everything','Clothing','Bags','Accessories']
const text=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):''
const link=(v:unknown)=>{const url=text(v,1600);if(url&&!/^(https:\/\/|\/)/.test(url))throw new Error('Photo and video links must start with https://');return url||null}
const percent=(v:unknown)=>Math.min(100,Math.max(0,Math.round(Number(v)*10)/10||0))

function validate(body:any){
  const productIds=[...new Set((Array.isArray(body.product_ids)?body.product_ids:[]).map((id:unknown)=>text(id,80)).filter(Boolean))].slice(0,12) as string[]
  const hotspots=(Array.isArray(body.hotspots)?body.hotspots:[]).filter((spot:any)=>productIds.includes(spot?.productId)).map((spot:any)=>({productId:spot.productId,x:percent(spot.x),y:percent(spot.y)}))
  const chosen=collections.filter(name=>Array.isArray(body.collections)&&body.collections.includes(name))
  const afterRow=Math.min(20,Math.max(0,Math.trunc(Number(body.after_row)||0)))
  return {title:text(body.title,120)||null,body:text(body.body,400)||null,image_url:link(body.image_url),video_url:link(body.video_url),product_ids:productIds,hotspots,collections:chosen,after_row:afterRow,side:body.side==='right'?'right':'left',active:Boolean(body.active)}
}
async function handle(request:Request,run:(body:any)=>PromiseLike<{error:{message:string}|null}>){
  try{
    await requireAdmin()
    const {error}=await run(await request.json())
    if(error)throw new Error(error.message)
    return NextResponse.json({ok:true})
  }catch(error){const message=error instanceof Error?error.message:'Could not save the campaign.';return NextResponse.json({error:message},{status:message==='UNAUTHORIZED'?401:400})}
}
export const POST=(request:Request)=>handle(request,body=>getAdminSupabase().from('look_campaigns').insert(validate(body)))
export const PATCH=(request:Request)=>handle(request,body=>getAdminSupabase().from('look_campaigns').update(validate(body)).eq('id',text(body.id,40)))
export const DELETE=(request:Request)=>handle(request,body=>getAdminSupabase().from('look_campaigns').delete().eq('id',text(body.id,40)))

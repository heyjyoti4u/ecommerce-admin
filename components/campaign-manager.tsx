'use client'
import { useState, type FormEvent, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Save, Trash2, Upload } from 'lucide-react'
import { getBrowserSupabase } from '@/lib/supabase/browser'
import { confirmAction } from '@/lib/confirm'
import { productImage } from '@/lib/images'

type Spot={productId:string;x:number;y:number}
type Campaign={id?:string;title:string|null;body:string|null;image_url:string|null;video_url:string|null;product_ids:string[];hotspots:Spot[];collections:string[];after_row:number;side:string;active:boolean}
type Product={id:string;name:string;category:string;image:string}
const collections=[['Everything','Shop all'],['Clothing','Clothing'],['Bags','Bags'],['Accessories','Accessories']]
const blank:Campaign={title:'',body:'',image_url:'',video_url:'',product_ids:[],hotspots:[],collections:['Everything'],after_row:1,side:'left',active:true}

export default function CampaignManager({campaigns,products}:{campaigns:Campaign[];products:Product[]}){
  const router=useRouter()
  const [form,setForm]=useState<Campaign|null>(null)
  const [placing,setPlacing]=useState(''),[search,setSearch]=useState('')
  const [busy,setBusy]=useState(''),[error,setError]=useState('')
  const set=(patch:Partial<Campaign>)=>setForm(f=>f&&{...f,...patch})
  const byId=(id:string)=>products.find(p=>p.id===id)

  async function upload(file:File,kind:'image'|'video'){
    setError('')
    if(!file.type.startsWith(kind+'/')){setError(`Choose ${kind==='image'?'an image':'a video'} file.`);return}
    const limit=kind==='image'?8:50
    if(file.size>limit*1024*1024){setError(`The file must be under ${limit} MB.`);return}
    setBusy('Uploading…')
    try{
      const storage=getBrowserSupabase().storage.from('campaign-media')
      const path=kind+'/'+crypto.randomUUID()+'.'+(file.name.split('.').pop()?.toLowerCase()||'bin')
      const {error}=await storage.upload(path,file,{contentType:file.type})
      if(error)throw error
      const url=storage.getPublicUrl(path).data.publicUrl
      // Spots belong to the old photo, so a new one starts clean.
      set(kind==='image'?{image_url:url,hotspots:[]}:{video_url:url})
    }catch(x){setError(x instanceof Error?x.message:'Upload failed.')}finally{setBusy('')}
  }
  async function send(method:string,body:object){
    setBusy('Saving…');setError('')
    try{
      const r=await fetch('/api/campaigns',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),d=await r.json()
      if(!r.ok)throw new Error(d.error??'Save failed.')
      setForm(null);router.refresh()
    }catch(x){setError(x instanceof Error?x.message:'Save failed.')}finally{setBusy('')}
  }
  function submit(e:FormEvent){e.preventDefault();if(form)send(form.id?'PATCH':'POST',form)}
  async function remove(campaign:Campaign){if(await confirmAction({title:'Delete campaign?',text:'It disappears from the collection page.',confirmLabel:'Delete'}))send('DELETE',{id:campaign.id})}
  function toggleProduct(id:string){
    if(!form)return
    const on=form.product_ids.includes(id)
    set({product_ids:on?form.product_ids.filter(x=>x!==id):[...form.product_ids,id],hotspots:on?form.hotspots.filter(s=>s.productId!==id):form.hotspots})
    if(on&&placing===id)setPlacing('')
  }
  function place(e:MouseEvent<HTMLImageElement>){
    if(!form||!placing)return
    const box=e.currentTarget.getBoundingClientRect()
    const spot={productId:placing,x:Math.round((e.clientX-box.left)/box.width*1000)/10,y:Math.round((e.clientY-box.top)/box.height*1000)/10}
    set({hotspots:[...form.hotspots.filter(s=>s.productId!==placing),spot]});setPlacing('')
  }

  if(!form)return <>
    {error&&<div className="notice error">{error}</div>}
    <button className="primary-button" type="button" onClick={()=>{setForm({...blank});setError('')}}><Plus size={16}/> New campaign</button>
    <div className="look-list">
      {campaigns.map(c=><article key={c.id}>
        {c.image_url?<img src={productImage(c.image_url)} alt=""/>:c.video_url?<video src={c.video_url} muted/>:<div className="look-empty">No media</div>}
        <div><b>{c.title||'Untitled look'}</b><small>{c.active?'Live':'Hidden'} · {c.collections.map(name=>collections.find(x=>x[0]===name)?.[1]??name).join(', ')||'No collection'} · {c.product_ids.length} products</small></div>
        <button className="secondary-button" type="button" onClick={()=>{setForm({...c});setError('')}}>Edit</button>
        <button className="secondary-button" type="button" aria-label="Delete campaign" onClick={()=>remove(c)}><Trash2 size={15}/></button>
      </article>)}
      {!campaigns.length&&<p className="muted">No campaigns yet.</p>}
    </div>
  </>

  const found=products.filter(p=>(p.name+' '+p.category).toLowerCase().includes(search.toLowerCase()))
  return <form className="form-panel" onSubmit={submit}>
    {error&&<div className="notice error">{error}</div>}
    <p className="muted">Every field is optional.</p>
    <div className="form-grid">
      <label>Section title<input value={form.title??''} maxLength={120} placeholder="Shop the look" onChange={e=>set({title:e.target.value})}/></label>
      <label>Text<input value={form.body??''} maxLength={400} onChange={e=>set({body:e.target.value})}/></label>
    </div>
    <section className="upload-section"><h3>Campaign image</h3>
      <label className="upload-button"><Upload size={16}/> Upload image<input hidden type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f)upload(f,'image');e.target.value=''}}/></label>
      <input placeholder="Or paste image URL" value={form.image_url??''} onChange={e=>set({image_url:e.target.value})}/>
      {form.image_url&&<button type="button" className="secondary-button" onClick={()=>set({image_url:'',hotspots:[]})}>Remove image</button>}
    </section>
    <section className="upload-section"><h3>Video (plays instead of the image on the page)</h3>
      <label className="upload-button"><Upload size={16}/> Upload video<input hidden type="file" accept="video/mp4,video/webm,video/quicktime" onChange={e=>{const f=e.target.files?.[0];if(f)upload(f,'video');e.target.value=''}}/></label>
      <input placeholder="Or paste a direct .mp4 link" value={form.video_url??''} onChange={e=>set({video_url:e.target.value})}/>
      {form.video_url&&<><video className="look-preview" src={form.video_url} controls muted/><button type="button" className="secondary-button" onClick={()=>set({video_url:''})}>Remove video</button></>}
    </section>
    <section className="upload-section"><h3>Featured products ({form.product_ids.length}/12)</h3>
      <input placeholder="Search products" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="look-picker">{found.map(p=><label key={p.id} className={form.product_ids.includes(p.id)?'on':''}>
        <input type="checkbox" checked={form.product_ids.includes(p.id)} disabled={!form.product_ids.includes(p.id)&&form.product_ids.length>=12} onChange={()=>toggleProduct(p.id)}/>
        <img src={productImage(p.image)} alt=""/><span>{p.name}</span>
      </label>)}</div>
    </section>
    {form.image_url&&form.product_ids.length>0&&<section className="upload-section"><h3>Hotspots</h3>
      <p className="muted">Press a product, then click its place on the image.</p>
      <div className="look-chips">{form.product_ids.map(id=>{const placed=form.hotspots.some(s=>s.productId===id);return <span key={id}><button type="button" className={placing===id?'primary-button':'secondary-button'} onClick={()=>setPlacing(placing===id?'':id)}>{placed?'✓ ':''}{byId(id)?.name??id}</button>{placed&&<button type="button" className="secondary-button" aria-label="Remove hotspot" onClick={()=>set({hotspots:form.hotspots.filter(s=>s.productId!==id)})}>×</button>}</span>})}</div>
      <div className={'look-canvas'+(placing?' placing':'')}>
        <img src={productImage(form.image_url)} alt="Campaign" onClick={place}/>
        {form.hotspots.map(s=><i key={s.productId} style={{left:s.x+'%',top:s.y+'%'}} title={byId(s.productId)?.name}>{form.product_ids.indexOf(s.productId)+1}</i>)}
      </div>
    </section>}
    <section className="upload-section"><h3>Where it appears</h3>
      <div className="look-chips">{collections.map(([value,label])=><label key={value} className="check-row"><input type="checkbox" checked={form.collections.includes(value)} onChange={()=>set({collections:form.collections.includes(value)?form.collections.filter(x=>x!==value):[...form.collections,value]})}/> {label}</label>)}</div>
      <div className="form-grid">
        <label>Position<select value={form.after_row} onChange={e=>set({after_row:Number(e.target.value)})}><option value={0}>At the top</option>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>After {n*4} products</option>)}</select></label>
        <label>Side on laptop<select value={form.side} onChange={e=>set({side:e.target.value})}><option value="left">Left</option><option value="right">Right</option></select></label>
      </div>
    </section>
    <label className="check-row"><input type="checkbox" checked={form.active} onChange={e=>set({active:e.target.checked})}/> Show on storefront</label>
    <div className="form-actions"><button className="primary-button" disabled={Boolean(busy)}><Save size={16}/>{busy||'Save campaign'}</button><button type="button" className="secondary-button" onClick={()=>{setForm(null);setPlacing('')}}>Cancel</button></div>
  </form>
}

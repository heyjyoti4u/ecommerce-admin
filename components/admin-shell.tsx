'use client'
import Link, { useLinkStatus } from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { LayoutDashboard, Package, ShoppingCart, Users, Boxes, UserCog, LogOut, ExternalLink, Images, Menu, X } from 'lucide-react'
import { confirmAction } from '@/lib/confirm'
import { getBrowserSupabase } from '@/lib/supabase/browser'
import InstallApp from '@/components/install-app'

const nav = [
  { href:'/dashboard', label:'Overview', icon:LayoutDashboard },
  { href:'/products', label:'Products', icon:Package },
  { href:'/campaigns', label:'Shop the look', icon:Images },
  { href:'/orders', label:'Orders', icon:ShoppingCart },
  { href:'/inventory', label:'Inventory', icon:Boxes },
  { href:'/customers', label:'Customers', icon:Users },
  { href:'/staff', label:'Staff access', icon:UserCog, roles:['owner','admin'] },
]
// The four daily screens sit in the phone tab bar; the rest open from "More".
const tabs = [
  { href:'/dashboard', label:'Home', icon:LayoutDashboard },
  { href:'/orders', label:'Orders', icon:ShoppingCart },
  { href:'/products', label:'Products', icon:Package },
  { href:'/inventory', label:'Stock', icon:Boxes },
]
const storeUrl = process.env.NEXT_PUBLIC_STORE_URL || 'https://ecommerce-store-development.jyotimohanty289.workers.dev'
// Shows on the clicked item at once, while the server is still preparing the page.
function NavPending(){const {pending}=useLinkStatus();return pending?<i className="nav-pending" aria-label="Loading"/>:null}
export default function AdminShell({admin,children}:{admin:{name:string;email:string;role:string};children:ReactNode}) {
  const path=usePathname(), router=useRouter()
  async function signOut(){if(!await confirmAction({title:'Sign out?',text:'Are you sure you want to sign out?',confirmLabel:'Sign out',cancelLabel:'Stay signed in'}))return;await getBrowserSupabase().auth.signOut();router.replace('/login');router.refresh()}
  const [more,setMore]=useState(false)
  const allowed=nav.filter(item=>!item.roles || item.roles.includes(admin.role))
  const extra=allowed.filter(item=>!tabs.some(tab=>tab.href===item.href))
  const isOn=(href:string)=>path===href||path.startsWith(href+'/')
  return <div className="admin-app">
    <aside className="sidebar">
      <Link href="/dashboard" className="brand"><span className="brand-mark small">O</span><span><b>ORO</b><small>OPERATIONS</small></span></Link>
      <div className="store-label">STORE MANAGEMENT</div>
      <nav>{allowed.map(item=>{const Icon=item.icon;return <Link key={item.href} href={item.href} className={isOn(item.href)?'active':''}><Icon size={17}/><span>{item.label}</span><NavPending/></Link>})}</nav>
      <div className="sidebar-bottom"><a href={storeUrl} target="_blank" rel="noreferrer"><ExternalLink size={15}/> View storefront</a><div className="staff"><span className="avatar">{admin.name.slice(0,1).toUpperCase()}</span><span><b>{admin.name}</b><small>{admin.email}</small></span></div><button onClick={signOut}><LogOut size={16}/> Sign out</button></div>
    </aside>
    <main className="main-area"><header className="topbar"><div className="topbar-title"><span className="eyebrow">STORE WORKSPACE</span><strong>Good work starts with a clear view.</strong></div><Link href="/dashboard" className="topbar-brand"><span className="brand-mark small">O</span><span><b>ORO</b><small>OPERATIONS</small></span></Link><div className="topbar-actions"><span className="live-indicator">Connected workspace</span><InstallApp/></div></header>{children}</main>
    {more&&<div className="more-backdrop" onClick={()=>setMore(false)}>
      <div className="more-sheet" role="dialog" aria-label="More" onClick={event=>event.stopPropagation()}>
        <div className="more-head"><span className="avatar">{admin.name.slice(0,1).toUpperCase()}</span><span><b>{admin.name}</b><small>{admin.email}</small></span><button type="button" aria-label="Close" onClick={()=>setMore(false)}><X size={20}/></button></div>
        {extra.map(item=>{const Icon=item.icon;return <Link key={item.href} href={item.href} className={isOn(item.href)?'active':''} onClick={()=>setMore(false)}><Icon size={19}/>{item.label}</Link>})}
        <a href={storeUrl} target="_blank" rel="noreferrer"><ExternalLink size={19}/>View storefront</a>
        <button type="button" onClick={()=>{setMore(false);void signOut()}}><LogOut size={19}/>Sign out</button>
      </div>
    </div>}
    <nav className="tab-bar" aria-label="Primary">
      {tabs.map(tab=>{const Icon=tab.icon;return <Link key={tab.href} href={tab.href} className={!more&&isOn(tab.href)?'active':''} onClick={()=>setMore(false)}><Icon size={20}/><span>{tab.label}</span><NavPending/></Link>})}
      <button type="button" className={more||extra.some(item=>isOn(item.href))?'active':''} aria-expanded={more} onClick={()=>setMore(!more)}><Menu size={20}/><span>More</span></button>
    </nav>
  </div>
}
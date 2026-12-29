'use client';

import {useState,useEffect,useCallback} from 'react';
import {createClient} from '@/lib/supabase';
import Link from 'next/link';
import {Bell,CheckCheck} from 'lucide-react';

type Notice={
  id:string;
  title:string;
  destination:string;
  created_at:string;
  read_at:string|null;
};

export default function NotificationCenter(){
  const [items,setItems]=useState<Notice[]>([]);
  const [message,setMessage]=useState('');

  const load=useCallback(async()=>{
    const {data,error}=await createClient().from('member_notifications')
      .select('id,title,destination,created_at,read_at')
      .order('created_at',{ascending:false}).limit(100);
    if(error)setMessage('Notifications indisponibles.');
    else{setItems(data||[]);setMessage('');}
  },[]);

  useEffect(()=>{
    void load();
    const timer=setInterval(load,30000);
    return ()=>clearInterval(timer);
  },[load]);

  async function mark(id?:string){
    let query=createClient().from('member_notifications')
      .update({read_at:new Date().toISOString()}).is('read_at',null);
    if(id)query=query.eq('id',id);
    const {error}=await query;
    if(error)setMessage('Action impossible.');
    else await load();
  }

  return <div className="space-y-4">
    {message&&<p role="status">{message}</p>}
    <button className="flex gap-2 rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]"
      onClick={()=>mark()}><CheckCheck/>Tout marquer comme lu</button>
    {!items.length&&<p>Aucune notification.</p>}
    {items.map(n=><article key={n.id}
      className={'space-y-2 rounded-xl bg-[#10243c] p-4 '+(!n.read_at?'border-l-4 border-[#e5bb64]':'opacity-75')}>
      <Link href={n.destination} className="flex gap-2 font-bold text-[#e5bb64]">
        <Bell size={20}/>{n.title}
      </Link>
      <p className="text-xs text-slate-400">{new Date(n.created_at).toLocaleString('fr-FR')}</p>
      {!n.read_at&&<button onClick={()=>mark(n.id)} className="text-sm text-[#e5bb64]">
        Marquer comme lu
      </button>}
    </article>)}
  </div>;
}

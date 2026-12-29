'use client';

import {useEffect,useState} from 'react';
import {createClient} from '@/lib/supabase';
import Link from 'next/link';
import {Bell} from 'lucide-react';

export default function NotificationBell(){
  const [count,setCount]=useState(0);

  useEffect(()=>{
    let active=true;
    async function load(){
      const {count,error}=await createClient().from('member_notifications')
        .select('id',{count:'exact',head:true}).is('read_at',null);
      if(active&&!error)setCount(count||0);
    }
    void load();
    const timer=setInterval(load,30000);
    return ()=>{active=false;clearInterval(timer);};
  },[]);

  return <Link href="/notifications" className="inline-flex items-center gap-2 text-[#e5bb64]">
    <Bell size={20}/>Notifications
    {count>0&&<span className="rounded-full bg-red-600 px-2 text-white">
      {count>99?'99+':count}
    </span>}
  </Link>;
}

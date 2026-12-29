'use client';

import { useState,useEffect,useCallback,useRef } from 'react';
import { createClient } from '@/lib/supabase';
import Link from 'next/link';
import { BadgeCheck,Send,ThumbsUp,Trash2,Flag } from 'lucide-react';

type Post={
  id:string;
  author_id:string;
  body:string;
  media_kind:string|null;
  media_path:string|null;
  hidden:boolean;
  created_at:string;
};

type Comment={
  id:string;
  post_id:string;
  author_id:string;
  body:string;
  hidden:boolean;
  created_at:string;
};

type Like={post_id:string;user_id:string};

const categories=[
  ['publication','Publications'],
  ['actualite','Actualités'],
  ['investissement','Investissements'],
  ['experience','Expériences']
];

const button='rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-40';

export default function GeneralFeed(){
  const [uid,setUid]=useState('');
  const [admin,setAdmin]=useState(false);
  const [posts,setPosts]=useState<Post[]>([]);
  const [comments,setComments]=useState<Comment[]>([]);
  const [likes,setLikes]=useState<Like[]>([]);
  const [names,setNames]=useState<Record<string,string>>({});
  const [verified,setVerified]=useState<string[]>([]);
  const [urls,setUrls]=useState<Record<string,string>>({});
  const [category,setCategory]=useState('publication');
  const [body,setBody]=useState('');
  const [file,setFile]=useState<File|null>(null);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const fileRef=useRef<HTMLInputElement>(null);

  useEffect(()=>{
    async function init(){
      const db=createClient();
      const {data}=await db.auth.getUser();
      if(!data.user)return;
      setUid(data.user.id);
      const {data:r}=await db.from('account_roles')
        .select('role').eq('user_id',data.user.id).maybeSingle();
      setAdmin(['admin','principal_admin'].includes(r?.role||''));
    }
    void init();
  },[]);

  const load=useCallback(async()=>{
    const db=createClient();
    const {data,error}=await db.from('feed_posts')
      .select('*').eq('category',category)
      .order('created_at',{ascending:false}).limit(40);

    if(error){setMessage('Chargement impossible.');return;}

    const rows=(data||[]) as Post[];
    setPosts(rows);

    if(!rows.length){
      setComments([]);setLikes([]);setUrls({});return;
    }

    const ids=rows.map(p=>p.id);

    const [c,l]=await Promise.all([
      db.from('feed_comments').select('*').in('post_id',ids)
        .order('created_at',{ascending:true}).limit(1000),
      db.from('feed_likes').select('post_id,user_id')
        .in('post_id',ids).limit(1000)
    ]);

    if(c.error||l.error)setMessage('Interactions partiellement disponibles.');

    const replies=(c.data||[]) as Comment[];
    setComments(replies);
    setLikes(l.data||[]);

    const authors=[...new Set([
      ...rows.map(p=>p.author_id),
      ...replies.map(p=>p.author_id)
    ])];

    const [p,v]=await Promise.all([
      db.from('profiles').select('id,full_name').in('id',authors),
      db.from('profile_verifications').select('user_id')
        .eq('status','verified').in('user_id',authors)
    ]);

    setNames(Object.fromEntries((p.data||[]).map(x=>[x.id,x.full_name])));
    setVerified((v.data||[]).map(x=>x.user_id));

    const media=await Promise.all(rows.filter(p=>p.media_path).map(async p=>{
      const {data}=await db.storage.from('kc-feed-media')
        .createSignedUrl(p.media_path!,300);
      return [p.id,data?.signedUrl||''];
    }));

    setUrls(Object.fromEntries(media));
  },[category]);

  useEffect(()=>{if(uid)void load();},[uid,load]);

  async function publish(){
    if(busy||!uid||(!body.trim()&&!file))return;
    setBusy(true);
    setMessage('');

    const db=createClient();
    const id=crypto.randomUUID();
    let path:string|null=null;
    let kind:string|null=null;
    let published=false;

    try{
      if(file){
        if(!['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(file.type)
          ||file.size>30*1024*1024){
          throw new Error('Fichier invalide ou supérieur à 30 Mo.');
        }

        path=`${uid}/${id}/media`;
        kind=file.type.startsWith('image/')?'image':'video';

        const {error}=await db.storage.from('kc-feed-media')
          .upload(path,file,{contentType:file.type,upsert:false});
        if(error)throw error;
      }

      const {error}=await db.from('feed_posts').insert({
        id,author_id:uid,body:body.trim(),category,
        media_kind:kind,media_path:path
      });

      if(error)throw error;

      published=true;
      setBody('');setFile(null);
      if(fileRef.current)fileRef.current.value='';
      setMessage('Publication envoyée.');
      await load();
    }catch(e){
      if(path&&!published)await db.storage.from('kc-feed-media').remove([path]);
      setMessage(e instanceof Error?e.message:'Publication impossible.');
    }finally{setBusy(false);}
  }

  async function comment(id:string){
    const text=(drafts[id]||'').trim();
    if(!text||busy)return;
    setBusy(true);
    try{
      const {error}=await createClient().from('feed_comments')
        .insert({post_id:id,author_id:uid,body:text});
      if(error)throw error;
      setDrafts(old=>({...old,[id]:''}));
      await load();
    }catch{setMessage('Commentaire impossible.');}
    finally{setBusy(false);}
  }

  async function like(id:string){
    if(busy)return;
    setBusy(true);
    const db=createClient();
    try{
      const result=likes.some(l=>l.post_id===id&&l.user_id===uid)
        ?await db.from('feed_likes').delete().eq('post_id',id).eq('user_id',uid)
        :await db.from('feed_likes').insert({post_id:id,user_id:uid});
      if(result.error)throw result.error;
      await load();
    }catch{setMessage('Action impossible.');}
    finally{setBusy(false);}
  }

  async function report(id:string,type:string){
    const reason=window.prompt('Motif du signalement');
    if(!reason||reason.trim().length<5)return;
    const {error}=await createClient().from('reports').insert({
      reporter_id:uid,target_id:id,target_type:type,
      reason:reason.trim(),status:'open'
    });
    setMessage(error?'Signalement impossible.':'Signalement transmis à KONGO PROTECT.');
  }

  async function remove(p:Post){
    if(!window.confirm('Supprimer cette publication ?'))return;
    const db=createClient();
    const {error}=await db.from('feed_posts').delete().eq('id',p.id);
    if(error){setMessage('Suppression impossible.');return;}
    if(p.media_path)await db.storage.from('kc-feed-media').remove([p.media_path]);
    await load();
  }

  async function moderate(id:string,hidden:boolean,table:'feed_posts'|'feed_comments'){
    if(!admin)return;
    const {error}=await createClient().from(table)
      .update({hidden:!hidden}).eq('id',id);
    if(error)setMessage('Modération impossible.');
    else await load();
  }

  function author(id:string){
    return <span className="inline-flex items-center gap-2 font-bold text-[#e5bb64]">
      {names[id]||'Membre KONGO CONNECT'}
      {verified.includes(id)&&<BadgeCheck size={19} className="text-green-400"/>}
    </span>;
  }

  return <div className="space-y-5">
    <h2 className="text-xl font-bold text-[#e5bb64]">Fil d’actualité</h2>

    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {categories.map(([id,label])=><button key={id} disabled={busy}
        onClick={()=>setCategory(id)}
        className={'rounded-xl p-3 '+(id===category?'bg-[#e5bb64] text-[#071426]':'bg-[#10243c]')}>
        {label}
      </button>)}
    </div>

    <section className="space-y-3 rounded-2xl bg-[#10243c] p-4">
      <textarea className="w-full rounded-xl bg-[#071426] p-4"
        value={body} maxLength={10000}
        onChange={e=>setBody(e.target.value)}
        placeholder="Partagez votre idée ou votre actualité..."/>
      <input ref={fileRef} type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
        onChange={e=>setFile(e.target.files?.[0]||null)}/>
      <div className="flex flex-wrap items-center gap-4">
        <button className={button} disabled={!uid||busy||(!body.trim()&&!file)}
          onClick={publish}>Publier</button>
        <Link href="/publier" className="text-[#e5bb64]">Déposer un projet</Link>
        <button onClick={()=>load()}>Actualiser</button>
      </div>
    </section>

    {message&&<p role="status" className="text-[#e5bb64]">{message}</p>}
    {!posts.length&&<p>Aucune publication.</p>}

    {posts.map(p=><article key={p.id}
      className="space-y-4 rounded-2xl border border-white/10 bg-[#10243c] p-4">

      {author(p.author_id)}
      <p className="text-xs text-slate-400">
        {new Date(p.created_at).toLocaleString('fr-FR')}
        {p.hidden&&' · Masqué'}
      </p>
      <p className="whitespace-pre-wrap break-words">{p.body}</p>

      {urls[p.id]&&p.media_kind==='image'&&
        <img src={urls[p.id]} alt="Publication" className="max-h-[500px] w-full rounded-xl object-contain"/>}

      {urls[p.id]&&p.media_kind==='video'&&
        <video src={urls[p.id]} controls playsInline className="max-h-[500px] w-full rounded-xl"/>}

      <div className="flex flex-wrap gap-4 text-[#e5bb64]">
        <button disabled={busy||p.hidden} onClick={()=>like(p.id)} className="flex gap-2">
          <ThumbsUp size={18}/> J’aime ({likes.filter(l=>l.post_id===p.id).length})
        </button>
        <button onClick={()=>report(p.id,'feed_post')} className="flex gap-2">
          <Flag size={17}/> Signaler
        </button>
        {p.author_id===uid&&<button aria-label="Supprimer" onClick={()=>remove(p)}>
          <Trash2 size={20} className="text-red-400"/>
        </button>}
        {admin&&<button onClick={()=>moderate(p.id,p.hidden,'feed_posts')}>
          {p.hidden?'Rétablir':'Masquer'}
        </button>}
      </div>

      {comments.filter(c=>c.post_id===p.id).map(c=>
        <div key={c.id} className="ml-3 rounded-xl bg-[#071426] p-3">
          {author(c.author_id)}
          <p className="text-xs text-slate-400">
            {new Date(c.created_at).toLocaleString('fr-FR')}
            {c.hidden&&' · Masqué'}
          </p>
          <p className="break-words">{c.body}</p>
          <button className="text-xs text-slate-400"
            onClick={()=>report(c.id,'feed_comment')}>Signaler</button>
          {admin&&<button className="ml-3 text-xs text-red-400"
            onClick={()=>moderate(c.id,c.hidden,'feed_comments')}>
            {c.hidden?'Rétablir':'Masquer'}
          </button>}
        </div>)}

      {!p.hidden&&<form className="flex gap-2" onSubmit={e=>{
        e.preventDefault();void comment(p.id);
      }}>
        <input className="min-w-0 flex-1 rounded-xl bg-[#071426] p-3"
          value={drafts[p.id]||''} maxLength={4000}
          onChange={e=>setDrafts(old=>({...old,[p.id]:e.target.value}))}
          placeholder="Écrire un commentaire..."/>
        <button className={button} disabled={busy||!(drafts[p.id]||'').trim()}>
          <Send size={18}/>
        </button>
      </form>}
    </article>)}
  </div>;
}

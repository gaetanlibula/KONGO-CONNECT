'use client';

import { useState,useEffect,useCallback } from 'react';
import { createClient } from '@/lib/supabase';
import Link from 'next/link';
import {
  ShieldCheck,Lock,Download,KeyRound,Clock,FileText
} from 'lucide-react';

type Deposit = {
  id:string;
  project_id:string;
  owner_id:string;
  filename:string;
  mime_type:string;
  file_size:number;
  sha256:string;
  created_at:string;
};

type Contact = {
  id:string;
  project_id:string;
  requester_id:string;
  status:string;
};

type Grant = {
  id:string;
  deposit_id:string;
  contact_id:string;
  owner_id:string;
  recipient_id:string;
  expires_at:string;
  granted_at:string;
  revoked_at:string|null;
};

type Event = {
  id:number;
  grant_id:string;
  actor_id:string|null;
  action:string;
  created_at:string;
};

type Selection = {
  contact:string;
  days:number;
  consent:boolean;
};

const panel =
  'space-y-4 rounded-2xl bg-[#10243c] p-5';

const button =
  'rounded-xl bg-[#e5bb64] px-4 py-3 font-bold text-[#071426] disabled:opacity-40';

const field =
  'w-full rounded-xl border border-white/10 bg-[#071426] p-3';

const actions:Record<string,string> = {
  granted:'Autorisation accordée',
  revoked:'Autorisation révoquée',
  download_requested:'Demande de téléchargement autorisée'
};

function active(grant:Grant) {
  return !grant.revoked_at
    && Date.parse(grant.expires_at)>Date.now();
}

export default function VaultSharing({
  userId
}:{userId:string}) {

  const [deposits,setDeposits] = useState<Deposit[]>([]);
  const [contacts,setContacts] = useState<Contact[]>([]);
  const [grants,setGrants] = useState<Grant[]>([]);
  const [events,setEvents] = useState<Event[]>([]);
  const [names,setNames] = useState<Record<string,string>>({});
  const [titles,setTitles] = useState<Record<string,string>>({});
  const [selections,setSelections] =
    useState<Record<string,Selection>>({});
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [message,setMessage] = useState('');

  const load = useCallback(async()=>{
    const db = createClient();

    const [d,c,g,e,p] = await Promise.all([
      db.from('project_deposits')
        .select('id,project_id,owner_id,filename,mime_type,file_size,sha256,created_at')
        .order('created_at',{ascending:false})
        .limit(200),

      db.from('project_contact_requests')
        .select('id,project_id,requester_id,status')
        .eq('status','accepted')
        .limit(200),

      db.from('project_vault_grants')
        .select('*')
        .order('granted_at',{ascending:false})
        .limit(200),

      db.from('project_vault_events')
        .select('*')
        .order('created_at',{ascending:false})
        .limit(150),

      db.from('projects')
        .select('id,title')
        .eq('owner_id',userId)
        .limit(200)
    ]);

    if (d.error||c.error||g.error||e.error||p.error) {
      setMessage('Chargement incomplet du coffre-fort.');
    }

    setDeposits(d.data||[]);
    setContacts(c.data||[]);
    setGrants(g.data||[]);
    setEvents(e.data||[]);

    setTitles(Object.fromEntries(
      (p.data||[]).map(x=>[x.id,x.title])
    ));

    const users = [...new Set([
      ...(c.data||[]).map(x=>x.requester_id),
      ...(g.data||[]).map(x=>x.recipient_id),
      ...(g.data||[]).map(x=>x.owner_id)
    ])];

    if (users.length) {
      const {data} = await db.from('profiles')
        .select('id,full_name')
        .in('id',users);

      setNames(Object.fromEntries(
        (data||[]).map(x=>[x.id,x.full_name])
      ));
    }

    setLoading(false);
  },[userId]);

  useEffect(()=>{
    void load();
  },[load]);

  function selection(id:string):Selection {
    return selections[id]||{
      contact:'',
      days:7,
      consent:false
    };
  }

  function change(id:string,values:Partial<Selection>) {
    setSelections(old=>({
      ...old,
      [id]:{
        ...(old[id]||{
          contact:'',
          days:7,
          consent:false
        }),
        ...values
      }
    }));
  }

  function member(id:string) {
    return names[id]||`Membre ${id.slice(-6)}`;
  }

  async function share(deposit:Deposit) {
    const item = selection(deposit.id);

    if (busy||!item.contact||!item.consent) return;

    setBusy(true);
    setMessage('');

    try {
      const {error} = await createClient()
        .rpc('kc_vault_grant',{
          p_deposit:deposit.id,
          p_contact:item.contact,
          p_days:item.days
        });

      if (error) throw error;

      change(deposit.id,{consent:false});
      setMessage('Autorisation de partage enregistrée.');
      await load();

    } catch {
      setMessage('Partage refusé. Vérifiez la mise en relation.');
    } finally {
      setBusy(false);
    }
  }

  async function revoke(grant:Grant) {

    if (busy) return;

    if (!window.confirm(
      'Retirer cette autorisation de téléchargement ?'
    )) return;

    setBusy(true);

    try {
      const {error} = await createClient()
        .rpc('kc_vault_revoke',{
          p_grant:grant.id
        });

      if (error) throw error;

      setMessage('Autorisation révoquée.');
      await load();

    } catch {
      setMessage('La révocation a échoué.');
    } finally {
      setBusy(false);
    }
  }

  async function download(deposit:Deposit) {
    if (busy) return;

    setBusy(true);
    setMessage('Vérification des droits et du document...');

    try {
      const db = createClient();

      const {data:path,error:permissionError} =
        await db.rpc('kc_vault_prepare_download',{
          p_deposit:deposit.id
        });

      if (permissionError||typeof path!=='string') {
        throw new Error('Autorisation absente ou expirée.');
      }

      const {data:blob,error} = await db.storage
        .from('kc-project-vault')
        .download(path);

      if (error||!blob) {
        throw new Error('Téléchargement non autorisé.');
      }

      const digest = await crypto.subtle.digest(
        'SHA-256',
        await blob.arrayBuffer()
      );

      const hash = Array.from(new Uint8Array(digest))
        .map(x=>x.toString(16).padStart(2,'0'))
        .join('');

      if (hash!==deposit.sha256.toLowerCase()) {
        throw new Error(
          'Intégrité non confirmée. Téléchargement interrompu.'
        );
      }

      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href=url;
      a.download=deposit.filename.replace(/[\\/]/g,'_');

      document.body.appendChild(a);
      a.click();
      a.remove();

      setTimeout(()=>URL.revokeObjectURL(url),15000);

      setMessage('Document vérifié. Téléchargement lancé.');

      await load();

    } catch(error) {
      setMessage(error instanceof Error
        ?error.message
        :'Téléchargement impossible.');
    } finally {
      setBusy(false);
    }
  }

  function documentInfo(deposit:Deposit) {

    return (
      <div className="space-y-2">

        <h3 className="flex items-center gap-2 break-all font-bold">
          <FileText size={20}/>
          {deposit.filename}
        </h3>

        <p className="text-sm text-slate-400">
          {(deposit.file_size/1048576).toFixed(2)} Mo
          · {new Date(deposit.created_at).toLocaleDateString('fr-FR')}
        </p>

        <p className="break-all text-xs text-slate-400">
          SHA-256 : {deposit.sha256}
        </p>

      </div>
    );
  }

  if (loading) return <p>Chargement sécurisé...</p>;

  const own = deposits.filter(d=>d.owner_id===userId);

  const shared = deposits.filter(d=>d.owner_id!==userId);

  return (
    <div className="space-y-5">

      <section className={panel}>

        <div className="flex items-center gap-3 text-[#e5bb64]">
          <ShieldCheck size={30}/>
          <h2 className="text-xl font-bold">
            Espace documentaire confidentiel
          </h2>
        </div>

        <p className="text-slate-300">
          Vous contrôlez les documents que vous souhaitez
          partager et les personnes autorisées à les consulter.
        </p>

        <Link href="/publier/mes-projets"
          className="inline-block text-[#e5bb64]">
          Gérer mes projets et mes dépôts
        </Link>

      </section>

      {message&&(
        <p role="status" className={panel}>
          {message}
        </p>
      )}

      <section className={panel}>

        <h2 className="flex items-center gap-2 font-bold text-[#e5bb64]">
          <Lock size={20}/> Mes documents
        </h2>

        {!own.length&&<p>Aucun document déposé.</p>}

        {own.map(deposit=>{

          const options = contacts.filter(c=>
            c.project_id===deposit.project_id
            &&c.requester_id!==userId
          );

          const config=selection(deposit.id);

          return (
            <article key={deposit.id}
              className="space-y-4 rounded-xl bg-[#071426] p-4">

              <p className="font-bold text-[#e5bb64]">
                {titles[deposit.project_id]||'Mon projet'}
              </p>

              {documentInfo(deposit)}

              <button className={button}
                disabled={busy}
                onClick={()=>download(deposit)}>
                Télécharger mon document
              </button>

              <div className="space-y-3 border-t border-white/10 pt-4">

                <h4 className="font-bold">
                  Autoriser un partenaire
                </h4>

                <select
                  value={config.contact}
                  onChange={e=>change(deposit.id,{
                    contact:e.target.value,
                    consent:false
                  })}
                  className={field}>

                  <option value="">
                    Sélectionner un partenaire
                  </option>

                  {options.map(c=>(
                    <option key={c.id} value={c.id}>
                      {member(c.requester_id)}
                    </option>
                  ))}

                </select>

                <select
                  value={config.days}
                  onChange={e=>change(deposit.id,{
                    days:Number(e.target.value),
                    consent:false
                  })}
                  className={field}>

                  <option value={1}>24 heures</option>
                  <option value={7}>7 jours</option>
                  <option value={30}>30 jours</option>

                </select>

                {!options.length&&(
                  <p className="text-sm text-slate-400">
                    Aucune mise en relation acceptée pour ce projet.
                  </p>
                )}

                <label className="flex items-start gap-3 text-sm">

                  <input type="checkbox"
                    checked={config.consent}
                    onChange={e=>change(deposit.id,{
                      consent:e.target.checked
                    })}/>

                  J'autorise ce partenaire à télécharger
                  ce document pendant la durée sélectionnée.

                </label>

                <button
                  disabled={busy||!config.contact||!config.consent}
                  className={button}
                  onClick={()=>share(deposit)}>

                  Autoriser le partage

                </button>

              </div>

            </article>
          );
        })}

      </section>

      <section className={panel}>

        <h2 className="flex items-center gap-2 font-bold text-[#e5bb64]">
          <KeyRound size={20}/> Autorisations accordées
        </h2>

        {!grants.some(g=>g.owner_id===userId)&&(
          <p>Aucune autorisation accordée.</p>
        )}

        {grants.filter(g=>g.owner_id===userId).map(g=>(
          <article key={g.id}
            className="space-y-3 rounded-xl bg-[#071426] p-4">

            <h3 className="font-bold">
              {own.find(d=>d.id===g.deposit_id)?.filename
                ||'Document'}
            </h3>

            <p>{member(g.recipient_id)}</p>

            <p className="flex items-center gap-2 text-sm text-slate-400">
              <Clock size={16}/>
              Expiration : {new Date(g.expires_at).toLocaleString('fr-FR')}
            </p>

            <p className={active(g)?'text-green-400':'text-red-400'}>
              {g.revoked_at?'Révoquée':active(g)?'Active':'Expirée'}
            </p>

            {active(g)&&(
              <button
                disabled={busy}
                onClick={()=>revoke(g)}
                className="rounded-xl bg-red-700 px-4 py-3 font-bold text-white">

                Révoquer l'autorisation

              </button>
            )}

          </article>
        ))}

      </section>

      <section className={panel}>

        <h2 className="font-bold text-[#e5bb64]">
          Documents partagés avec moi
        </h2>

        {!shared.length&&(
          <p>Aucun document accessible actuellement.</p>
        )}

        {shared.map(d=>(
          <article key={d.id}
            className="space-y-3 rounded-xl bg-[#071426] p-4">

            {documentInfo(d)}

            <p>Propriétaire : {member(d.owner_id)}</p>

            <button className={button}
              disabled={busy}
              onClick={()=>download(d)}>

              <span className="flex items-center gap-2">
                <Download size={18}/>
                Télécharger en toute confidentialité
              </span>

            </button>

          </article>
        ))}

      </section>

      <section className={panel}>

        <h2 className="font-bold text-[#e5bb64]">
          Historique des accès
        </h2>

        {!events.length&&<p>Aucune opération enregistrée.</p>}

        {events.map(event=>(
          <div key={event.id}
            className="rounded-xl bg-[#071426] p-3">

            <p className="font-semibold">
              {actions[event.action]||event.action}
            </p>

            <p className="text-xs text-slate-400">
              {new Date(event.created_at).toLocaleString('fr-FR')}
            </p>

          </div>
        ))}

      </section>

      <p className="text-sm text-slate-400">
        Une révocation bloque les futurs téléchargements.
        Elle ne peut pas effacer les copies déjà téléchargées.
      </p>

    </div>
  );
}

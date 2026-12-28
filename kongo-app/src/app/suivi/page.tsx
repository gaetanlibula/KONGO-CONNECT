import { Suspense } from 'react';
import { connection } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import Link from 'next/link';

const kinds: Record<string,string> = {
  objective: 'Objectif',
  milestone: 'Étape',
  activity: 'Activité',
  expense: 'Dépense'
};

const statuses: Record<string,string> = {
  planned: 'Prévu',
  in_progress: 'En cours',
  completed: 'Terminé'
};

async function addItem(formData: FormData) {
  'use server';

  await requireUser();
  const supabase = await createClient();

  const kind = String(formData.get('kind') || '');
  const amount = String(formData.get('amount') || '');
  const currency = String(formData.get('currency') || '').toUpperCase();

  if (!Object.keys(kinds).includes(kind)) {
    throw new Error('Type invalide.');
  }

  if (kind === 'expense' &&
      (!/^\d{1,12}(\.\d{1,2})?$/.test(amount) || !/^[A-Z]{3}$/.test(currency))) {
    throw new Error('Montant ou devise invalide.');
  }

  const { error } = await supabase
    .from('project_followup_items')
    .insert({
      project_id: String(formData.get('project') || ''),
      kind,
      title: String(formData.get('title') || '').trim(),
      notes: String(formData.get('notes') || '').trim(),
      due_date: String(formData.get('due') || '') || null,
      amount: kind === 'expense' ? Number(amount) : null,
      currency: kind === 'expense' ? currency : null
    });

  if (error) throw new Error('Enregistrement impossible.');

  revalidatePath('/suivi');
}

async function updateStatus(formData: FormData) {
  'use server';

  await requireUser();
  const supabase = await createClient();
  const status = String(formData.get('status') || '');

  if (!Object.keys(statuses).includes(status)) {
    throw new Error('Statut invalide.');
  }

  const {data,error} = await supabase
    .from('project_followup_items')
    .update({status})
    .eq('id',String(formData.get('id') || ''))
    .select('id')
    .maybeSingle();

  if (error || !data) throw new Error('Action non autorisée.');

  revalidatePath('/suivi');
}

async function addComment(formData: FormData) {
  'use server';

  await requireUser();
  const supabase = await createClient();

  const {error} = await supabase
    .from('project_followup_comments')
    .insert({
      item_id: String(formData.get('item') || ''),
      body: String(formData.get('body') || '').trim()
    });

  if (error) throw new Error('Commentaire impossible.');

  revalidatePath('/suivi');
}

async function manageAccess(formData: FormData) {
  'use server';

  await requireUser();
  const supabase = await createClient();

  const project = String(formData.get('project') || '');
  const member = String(formData.get('member') || '');
  const operation = String(formData.get('operation') || '');

  if (operation === 'grant') {
    const {error} = await supabase
      .from('project_followup_access')
      .insert({project_id:project, member_id:member});

    if (error) throw new Error('Accès non autorisé ou déjà accordé.');

  } else if (operation === 'revoke') {
    const {error} = await supabase
      .from('project_followup_access')
      .delete()
      .eq('project_id',project)
      .eq('member_id',member);

    if (error) throw new Error('Retrait impossible.');
  } else {
    throw new Error('Action invalide.');
  }

  revalidatePath('/suivi');
}

async function Content() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const [projects,items,access,contacts,role,entitlement] =
    await Promise.all([
      supabase.from('projects')
        .select('id,title,budget,currency')
        .eq('owner_id',user.id),

      supabase.from('project_followup_items')
        .select('*').order('created_at',{ascending:false}).limit(250),

      supabase.from('project_followup_access').select('*'),

      supabase.from('project_contact_requests')
        .select('project_id,requester_id')
        .eq('status','accepted')
        .neq('requester_id',user.id),

      supabase.from('account_roles').select('role')
        .eq('user_id',user.id).maybeSingle(),

      supabase.from('premium_entitlements').select('valid_until')
        .eq('user_id',user.id).maybeSingle()
    ]);

  const enabled = role.data?.role === 'principal_admin' ||
    Boolean(entitlement.data && Date.parse(entitlement.data.valid_until)>Date.now());

  const names = new Map(
    (projects.data || []).map(p => [p.id,p.title])
  );

  const itemIds = (items.data || []).map(i => i.id);

  const comments = itemIds.length
    ? await supabase.from('project_followup_comments')
        .select('*').in('item_id',itemIds)
        .order('created_at',{ascending:true}).limit(1000)
    : {data:[],error:null};

  const contactIds = [...new Set((contacts.data || []).map(c => c.requester_id))];

  const profiles = contactIds.length
    ? await supabase.from('profiles').select('id,full_name').in('id',contactIds)
    : {data:[],error:null};

  const memberNames = new Map(
    (profiles.data || []).map(p => [p.id,p.full_name])
  );

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <SocialNavigation />

      <div className="mx-auto max-w-5xl space-y-4 p-4">

        <h1 className="text-2xl font-bold text-[#e5bb64]">
          Suivi Premium des projets
        </h1>

        {enabled ? (
          <p className="text-[#e5bb64]">Accès de suivi autorisé</p>
        ) : (
          <Link href="/premium" className="text-[#e5bb64]">
            Demander une adhésion Premium
          </Link>
        )}

        {(projects.data || []).map(p => (
          <div key={p.id} className="rounded-xl bg-[#10243c] p-4">
            <h2 className="font-bold">{p.title}</h2>
            <p>Budget prévu : {p.budget ?? 'Non renseigné'} {p.budget !== null ? p.currency : ''}</p>
          </div>
        ))}

        {enabled && Boolean(projects.data?.length) && (
          <form action={addItem}
            className="space-y-3 rounded-2xl bg-[#10243c] p-5">

            <h2 className="font-bold text-[#e5bb64]">
              Ajouter un élément de suivi
            </h2>

            <select name="project" required className="w-full rounded-xl bg-[#071426] p-3">
              {(projects.data || []).map(p => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>

            <select name="kind" className="w-full rounded-xl bg-[#071426] p-3">
              {Object.entries(kinds).map(([key,label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>

            <input name="title" required minLength={3} maxLength={160}
              placeholder="Titre"
              className="w-full rounded-xl bg-[#071426] p-3"/>

            <textarea name="notes" maxLength={5000}
              placeholder="Description et observations"
              className="w-full rounded-xl bg-[#071426] p-3"/>

            <label className="block text-sm">Échéance</label>
            <input name="due" type="date"
              className="w-full rounded-xl bg-[#071426] p-3"/>

            <input name="amount" type="number" min="0" step="0.01"
              placeholder="Montant si dépense"
              className="w-full rounded-xl bg-[#071426] p-3"/>

            <input name="currency" defaultValue="USD" maxLength={3}
              placeholder="Devise"
              className="w-full rounded-xl bg-[#071426] p-3"/>

            <button className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]">
              Enregistrer
            </button>
          </form>
        )}

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 font-bold text-[#e5bb64]">
            Partenaires autorisés
          </h2>

          {(contacts.data || []).map(c => {
            const granted = (access.data || []).some(a =>
              a.project_id===c.project_id && a.member_id===c.requester_id
            );

            return (
              <form key={`${c.project_id}-${c.requester_id}`}
                action={manageAccess} className="mb-3 space-y-2">

                <input type="hidden" name="project" value={c.project_id}/>
                <input type="hidden" name="member" value={c.requester_id}/>

                <p>{names.get(c.project_id) || 'Projet'}</p>
                <p>{memberNames.get(c.requester_id) || 'Partenaire'}</p>

                {(granted || enabled) && (
                  <button name="operation" value={granted?'revoke':'grant'}
                    className="rounded-xl bg-[#071426] p-3 text-[#e5bb64]">
                    {granted?'Retirer l’accès':'Autoriser le suivi'}
                  </button>
                )}
              </form>
            );
          })}

          {(access.data || []).filter(a=>a.owner_id===user.id).map(a=>(
            <form key={`${a.project_id}-${a.member_id}-access`}
              action={manageAccess} className="mt-2 text-sm">
              <input type="hidden" name="project" value={a.project_id}/>
              <input type="hidden" name="member" value={a.member_id}/>
              <button name="operation" value="revoke" className="text-red-400">
                Retirer l’accès — {names.get(a.project_id)||'Projet'} / {memberNames.get(a.member_id)||a.member_id.slice(0,8)}
              </button>
            </form>
          ))}
        </section>

        {items.error && <p>Chargement du suivi impossible.</p>}

        {(items.data || []).map(i => (
          <article key={i.id}
            className="space-y-3 rounded-2xl bg-[#10243c] p-5">

            <p className="text-sm text-[#e5bb64]">
              {names.get(i.project_id)||'Projet partagé'} · {kinds[i.kind]}
            </p>

            <h2 className="text-xl font-bold">{i.title}</h2>
            <p className="whitespace-pre-wrap">{i.notes}</p>
            <p>Échéance : {i.due_date||'Non définie'}</p>
            <p>Statut : {statuses[i.status]}</p>

            {i.amount!==null && (
              <p>Montant : {i.amount} {i.currency}</p>
            )}

            {i.owner_id===user.id && enabled && (
              <form action={updateStatus} className="flex gap-2">
                <input type="hidden" name="id" value={i.id}/>
                <select name="status" defaultValue={i.status}
                  className="rounded-xl bg-[#071426] p-3">
                  {Object.entries(statuses).map(([key,label])=>(
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
                <button className="rounded-xl bg-[#e5bb64] p-3 text-[#071426]">
                  Modifier
                </button>
              </form>
            )}

            <div className="space-y-2 border-t border-white/10 pt-3">
              {(comments.data||[]).filter(c=>c.item_id===i.id).map(c=>(
                <div key={c.id} className="rounded-xl bg-[#071426] p-3">
                  <p className="text-xs text-[#e5bb64]">
                    {c.author_id===user.id?'Vous':'Collaborateur'}
                  </p>
                  <p className="whitespace-pre-wrap">{c.body}</p>
                </div>
              ))}

              {(i.owner_id!==user.id || enabled) && (
                <form action={addComment} className="flex gap-2">
                  <input type="hidden" name="item" value={i.id}/>
                  <input name="body" required maxLength={3000}
                    placeholder="Commenter..."
                    className="min-w-0 flex-1 rounded-xl bg-[#071426] p-3"/>
                  <button className="rounded-xl bg-[#e5bb64] p-3 text-[#071426]">
                    Envoyer
                  </button>
                </form>
              )}
            </div>
          </article>
        ))}

        {!projects.data?.length && !items.data?.length && (
          <Link href="/publier" className="text-[#e5bb64]">
            Créer un projet pour commencer
          </Link>
        )}
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <Content />
    </Suspense>
  );
}

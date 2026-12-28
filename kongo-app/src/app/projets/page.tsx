import { Suspense } from 'react';
import { connection } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import Link from 'next/link';

const labels: Record<string,string> = {
  pending: 'En attente',
  accepted: 'Acceptée',
  declined: 'Refusée',
  withdrawn: 'Retirée',
  revoked: 'Accord révoqué'
};

async function requestContact(formData: FormData) {
  'use server';

  await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from('project_contact_requests')
    .insert({
      project_id: String(formData.get('project') || ''),
      message: String(formData.get('message') || '').trim()
    });

  if (error) throw new Error('Demande impossible ou déjà enregistrée.');

  revalidatePath('/projets');
}

async function respond(formData: FormData) {
  'use server';

  await requireUser();
  const supabase = await createClient();

  const status = String(formData.get('status') || '');

  if (!['accepted','declined','withdrawn','revoked'].includes(status)) {
    throw new Error('Décision invalide.');
  }

  const {data, error} = await supabase
    .from('project_contact_requests')
    .update({ status })
    .eq('id', String(formData.get('id') || ''))
    .select('id')
    .maybeSingle();

  if (error || !data) throw new Error('Action non autorisée.');

  revalidatePath('/projets');
}

async function Content({
  searchParams
}: {
  searchParams: Promise<{ q?: string }>
}) {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.slice(0, 160) : '';

  const [projects, own, requests] = await Promise.all([
    supabase.from('projects')
      .select('id,owner_id,title,description,sector,city,looking_for')
      .eq('status','published')
      .eq('visibility','public')
      .eq('hidden',false)
      .ilike('title', `%${query}%`)
      .order('created_at',{ascending:false})
      .limit(100),

    supabase.from('projects')
      .select('id,title')
      .eq('owner_id',user.id),

    supabase.from('project_contact_requests')
      .select('id,project_id,requester_id,message,status,created_at')
      .order('created_at',{ascending:false})
  ]);

  const names = new Map(
    [...(projects.data || []), ...(own.data || [])]
      .map(p => [p.id,p.title])
  );

  const existing = new Set(
    (requests.data || [])
      .filter(r => r.requester_id === user.id)
      .map(r => r.project_id)
  );

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <SocialNavigation />

      <div className="mx-auto max-w-5xl space-y-4 p-4">

        <h1 className="text-2xl font-bold text-[#e5bb64]">
          Projets et opportunités
        </h1>

        <form method="get" className="flex gap-2">
          <input
            name="q"
            defaultValue={query}
            placeholder="Rechercher un projet..."
            className="w-full rounded-xl bg-[#10243c] p-3"
          />
          <button className="rounded-xl bg-[#e5bb64] p-3 text-[#071426]">
            Rechercher
          </button>
        </form>

        <Link href="/publier" className="block text-[#e5bb64]">
          Publier mon projet
        </Link>

        {projects.error && <p>Chargement impossible.</p>}

        {!projects.error && !projects.data?.length && (
          <p>Aucun projet public disponible.</p>
        )}

        {(projects.data || []).map(p => (
          <article key={p.id}
            className="space-y-3 rounded-2xl bg-[#10243c] p-5">

            <h2 className="text-xl font-bold text-[#e5bb64]">
              {p.title}
            </h2>

            <p className="text-slate-400">{p.sector} · {p.city}</p>
            <p className="whitespace-pre-wrap break-words">{p.description}</p>
            {p.looking_for && <p>Recherche : {p.looking_for}</p>}

            {p.owner_id !== user.id &&
              !existing.has(p.id) && !requests.error && (
                <form action={requestContact} className="space-y-3">
                  <input type="hidden" name="project" value={p.id}/>
                  <textarea
                    name="message"
                    required minLength={10} maxLength={3000}
                    placeholder="Présentez votre intérêt pour ce projet..."
                    className="w-full rounded-xl bg-[#071426] p-3"
                  />
                  <button className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]">
                    Demander une mise en relation
                  </button>
                </form>
              )}

            {existing.has(p.id) && (
              <p className="text-[#e5bb64]">Demande déjà enregistrée.</p>
            )}
          </article>
        ))}

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 text-xl font-bold text-[#e5bb64]">
            Mes demandes de collaboration
          </h2>

          {requests.error && <p>Chargement impossible.</p>}

          {(requests.data || []).map(r => (
            <form key={r.id} action={respond}
              className="mb-3 space-y-3 rounded-xl bg-[#071426] p-4">

              <input type="hidden" name="id" value={r.id}/>

              <h3 className="font-bold">
                {names.get(r.project_id) || 'Projet'}
              </h3>

              <p>{r.requester_id === user.id ? 'Demande envoyée' : 'Demande reçue'}</p>
              <p className="whitespace-pre-wrap">{r.message}</p>

              <p className="text-[#e5bb64]">
                {labels[r.status] || r.status}
              </p>

              <div className="flex flex-wrap gap-3">
                {r.requester_id !== user.id && r.status === 'pending' && (
                  <>
                    <button name="status" value="accepted"
                      className="rounded-lg bg-[#e5bb64] p-3 text-[#071426]">
                      Accepter
                    </button>
                    <button name="status" value="declined"
                      className="rounded-lg border border-red-400 p-3 text-red-400">
                      Refuser
                    </button>
                  </>
                )}

                {r.requester_id !== user.id && r.status === 'accepted' && (
                  <button name="status" value="revoked"
                    className="text-red-400">
                    Révoquer l’accord
                  </button>
                )}

                {r.requester_id === user.id && r.status === 'pending' && (
                  <button name="status" value="withdrawn"
                    className="text-red-400">
                    Retirer ma demande
                  </button>
                )}
              </div>
            </form>
          ))}
        </section>
      </div>
    </main>
  );
}

export default function Page({
  searchParams
}: {
  searchParams: Promise<{q?: string}>
}) {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <Content searchParams={searchParams}/>
    </Suspense>
  );
}

import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser, createClient } from '@/lib/auth-server';
import Link from 'next/link';

async function adminClient() {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('account_roles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !['admin', 'principal_admin'].includes(data?.role || '')) notFound();

  return supabase;
}

async function reviewReport(formData: FormData) {
  'use server';

  const supabase = await adminClient();

  const id = String(formData.get('id') || '');
  const status = String(formData.get('status') || '');

  if (!['open','reviewing','resolved','dismissed'].includes(status)) {
    throw new Error('Statut invalide.');
  }

  const { error } = await supabase
    .from('reports')
    .update({ status })
    .eq('id', id);

  if (error) throw new Error('Modification impossible.');

  revalidatePath('/administration');
}

async function reviewMission(formData: FormData) {
  'use server';

  const supabase = await adminClient();
  const id = String(formData.get('id') || '');
  const status = String(formData.get('status') || '');
  const quote = String(formData.get('quote') || '').trim();
  const currency = String(formData.get('currency') || '').trim().toUpperCase();

  if (!['submitted','reviewing','quote_ready','closed','cancelled'].includes(status)) {
    throw new Error('Statut invalide.');
  }

  if (quote && (!/^\d{1,10}(\.\d{1,2})?$/.test(quote) || !/^[A-Z]{3}$/.test(currency))) {
    throw new Error('Devis invalide.');
  }

  if (status === 'quote_ready' && !quote) {
    throw new Error('Le montant du devis est obligatoire.');
  }

  const { error } = await supabase
    .from('descent_requests')
    .update({
      status,
      quote_amount: quote ? Number(quote) : null,
      quote_currency: quote ? currency : null
    })
    .eq('id', id);

  if (error) throw new Error('Modification impossible.');

  revalidatePath('/administration');
}

async function AdminContent() {
  await connection();
  const supabase = await adminClient();

  const [profiles, projects, premium, missions, reports] =
    await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('projects').select('id', { count: 'exact', head: true }),
      supabase.from('premium_requests').select('requester_id', { count: 'exact', head: true }),
      supabase.from('descent_requests').select('*', { count: 'exact' }).order('created_at', { ascending: false }).limit(100),
      supabase.from('reports').select('id,target_type,reason,status,created_at').order('created_at', { ascending: false }).limit(100)
    ]);

  const stats = [
    ['Membres', profiles.count],
    ['Projets', projects.count],
    ['Demandes Premium', premium.count],
    ['Missions DESCENTE', missions.count]
  ] as const;

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <div className="mx-auto max-w-6xl space-y-5 p-5">

        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO CONNECT — Administration centrale
        </h1>

        <Link href="/espace-membre" className="text-[#e5bb64]">
          Retour à KONGO CONNECT
        </Link>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-[#10243c] p-5">
              <p>{label}</p>
              <p className="mt-3 text-3xl font-bold text-[#e5bb64]">
                {value ?? '—'}
              </p>
            </div>
          ))}
        </div>

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 text-xl font-bold text-[#e5bb64]">
            Signalements
          </h2>

          {reports.error && <p>Chargement impossible.</p>}

          {!reports.error && !reports.data?.length && (
            <p>Aucun signalement.</p>
          )}

          {(reports.data || []).map(report => (
            <form key={report.id} action={reviewReport}
              className="mb-3 space-y-3 rounded-xl bg-[#071426] p-4">
              <input type="hidden" name="id" value={report.id}/>
              <p className="font-bold">{report.target_type}</p>
              <p>{report.reason}</p>
              <select name="status" defaultValue={report.status}
                className="rounded-xl bg-[#10243c] p-3">
                <option value="open">En attente</option>
                <option value="reviewing">En traitement</option>
                <option value="resolved">Résolu</option>
                <option value="dismissed">Classé</option>
              </select>
              <button className="ml-2 rounded-xl bg-[#e5bb64] p-3 text-[#071426]">
                Enregistrer
              </button>
            </form>
          ))}
        </section>

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 text-xl font-bold text-[#e5bb64]">
            KONGO DESCENTE — Demandes et devis
          </h2>

          {missions.error && <p>Chargement impossible.</p>}

          {!missions.error && !missions.data?.length && (
            <p>Aucune demande de mission.</p>
          )}

          {(missions.data || []).map(m => (
            <form key={m.id} action={reviewMission}
              className="mb-3 space-y-3 rounded-xl bg-[#071426] p-4">

              <input type="hidden" name="id" value={m.id}/>

              <h3 className="font-bold text-[#e5bb64]">{m.subject}</h3>
              <p>{m.location}</p>
              <p className="whitespace-pre-wrap">{m.details}</p>

              <select name="status" defaultValue={m.status} disabled={m.status==="quote_accepted"}
                className="w-full rounded-xl bg-[#10243c] p-3">
                <option value="submitted">Nouvelle demande</option>
                <option value="reviewing">En étude</option>
                <option value="quote_ready">Devis disponible</option>
<option value="quote_accepted">Devis accepté</option>
                <option value="closed">Clôturée</option>
                <option value="cancelled">Annulée</option>
              </select>

              <input
                name="quote" disabled={m.status==="quote_accepted"}
                type="number"
                min="0"
                step="0.01"
                placeholder="Montant du devis"
                defaultValue={m.quote_amount ?? ''}
                className="w-full rounded-xl bg-[#10243c] p-3"/>

              <input
                name="currency" disabled={m.status==="quote_accepted"}
                maxLength={3}
                placeholder="Devise, ex. USD"
                defaultValue={m.quote_currency ?? ''}
                className="w-full rounded-xl bg-[#10243c] p-3"/>

              <button disabled={m.status==="quote_accepted"} className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]">
                Enregistrer la décision
              </button>
            </form>
          ))}
        </section>

      </div>
    </main>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <AdminContent />
    </Suspense>
  );
}

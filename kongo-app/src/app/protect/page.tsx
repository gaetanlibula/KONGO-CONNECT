import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import Link from 'next/link';

const statuses: Record<string, string> = {
  open: 'En attente',
  reviewing: 'En cours de traitement',
  resolved: 'Résolu',
  dismissed: 'Classé'
};

async function ProtectContent() {
  await connection();
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('reports')
    .select('id,target_type,reason,status,created_at')
    .eq('reporter_id', user.id)
    .order('created_at', { ascending: false });

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <header className="mx-auto max-w-5xl p-6">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO PROTECT
        </h1>
        <p className="mt-2">Sécurité et confidentialité</p>
      </header>

      <SocialNavigation />

      <div className="mx-auto max-w-5xl space-y-4 p-4">
        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 font-bold text-[#e5bb64]">
            Protection de mon compte
          </h2>
          <div className="space-y-3">
            <Link href="/profil/modifier" className="block rounded-xl bg-[#071426] p-4">
              Gérer mes informations et ma visibilité
            </Link>
            <p className="text-sm text-slate-300">
              Ne communiquez jamais vos mots de passe ou codes de connexion.
            </p>
          </div>
        </section>

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 font-bold text-[#e5bb64]">
            Mes signalements
          </h2>

          {error && <p role="alert">Chargement impossible.</p>}

          {!error && !data?.length && (
            <p className="text-slate-400">Aucun signalement enregistré.</p>
          )}

          {(data || []).map(report => (
            <article key={report.id}
              className="mb-3 rounded-xl bg-[#071426] p-4">
              <p className="font-bold text-[#e5bb64]">
                {statuses[report.status] || report.status}
              </p>
              <p className="mt-2 whitespace-pre-wrap">
                {report.reason}
              </p>
              <p className="mt-2 text-xs text-slate-400">
                {new Date(report.created_at).toLocaleString('fr-FR')}
              </p>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

export default function ProtectPage() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <ProtectContent />
    </Suspense>
  );
}

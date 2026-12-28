import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';

type Report = {
  id: string;
  reason: string;
  status: string;
  target_type: string;
  created_at: string;
};

async function moderatorClient() {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('account_roles')
    .select('role,country_scope')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || data?.role !== 'moderator' || !data.country_scope) {
    notFound();
  }

  return { supabase, country: data.country_scope };
}

async function review(formData: FormData) {
  'use server';

  const { supabase } = await moderatorClient();

  const { data, error } = await supabase
    .from('reports')
    .update({ status: 'reviewing' })
    .eq('id', String(formData.get('id') || ''))
    .select('id')
    .maybeSingle();

  if (error || !data) throw new Error('Action non autorisée.');

  revalidatePath('/moderation');
}

async function Content() {
  await connection();
  const { supabase, country } = await moderatorClient();

  const { data, error } = await supabase.rpc('country_moderation_queue');
  const reports: Report[] = data || [];

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <SocialNavigation />

      <div className="mx-auto max-w-5xl space-y-4 p-5">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          Modération nationale — {country}
        </h1>

        {error && <p>Chargement impossible.</p>}
        {!error && !reports.length && <p>Aucun signalement dans votre périmètre.</p>}

        {reports.map(report => (
          <form key={report.id} action={review}
            className="space-y-3 rounded-2xl bg-[#10243c] p-5">
            <input type="hidden" name="id" value={report.id}/>
            <p className="font-bold text-[#e5bb64]">{report.target_type}</p>
            <p>{report.reason}</p>
            <p>Statut : {report.status}</p>

            {report.status === 'open' && (
              <button className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]">
                Prendre en charge
              </button>
            )}
          </form>
        ))}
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

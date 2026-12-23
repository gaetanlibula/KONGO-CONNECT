import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import ForumList from '@/components/forum-list';

async function ForumsContent() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const [profileResult, forumsResult, membershipResult] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('sectors, sector')
        .eq('id', user.id)
        .maybeSingle(),

      supabase
        .from('communities')
        .select('id, name, description, sector')
        .eq('hidden', false)
        .order('name'),

      supabase
        .from('community_members')
        .select('community_id')
        .eq('user_id', user.id)
    ]);

  const profile = profileResult.data;

  const sectors: string[] = profile?.sectors?.length
    ? profile.sectors
    : profile?.sector ? [profile.sector] : [];

  const joinedIds = (membershipResult.data || [])
    .map(item => item.community_id);

  return (
    <main className="min-h-screen bg-[#071426] text-white">

      <header className="mx-auto max-w-5xl px-5 py-6">

        <h1 className="text-xl font-bold text-[#e5bb64]">
          KONGO CONNECT
        </h1>

        <h2 className="mt-3 text-2xl font-bold">
          Forums professionnels
        </h2>

        <p className="mt-2 text-sm text-slate-400">
          Échangez avec les professionnels de votre secteur.
        </p>

      </header>

      <SocialNavigation />

      <div className="mx-auto max-w-5xl px-4 py-6">

        {forumsResult.error || profileResult.error || membershipResult.error ? (
          <p role="alert" className="text-red-400">
            Impossible de charger les communautés.
          </p>
        ) : (
          <ForumList
            forums={forumsResult.data || []}
            sectors={sectors}
            joinedIds={joinedIds}
          />
        )}

      </div>

    </main>
  );
}

export default function ForumsPage() {
  return (
    <Suspense fallback={<p>Chargement des forums...</p>}>
      <ForumsContent />
    </Suspense>
  );
}

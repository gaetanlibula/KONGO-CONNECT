import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import NetworkMatches from '@/components/network-matches';
import SocialNavigation from '@/components/social-navigation';

async function NetworkContent() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('sectors, sector')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    return <p role="alert">Impossible de charger votre profil.</p>;
  }

  const mySectors: string[] = profile?.sectors?.length
    ? profile.sectors
    : profile?.sector ? [profile.sector] : [];

  const { data: profiles, error } = mySectors.length
    ? await supabase
        .from('profiles')
        .select('id, full_name, headline, city, country_code, sectors, avatar_path')
        .eq('directory_visible', true)
        .neq('id', user.id)
        .overlaps('sectors', mySectors)
        .limit(100)
    : { data: [], error: null };

  const matching = (profiles || [])
    .map(member => ({
      ...member,
      commonSectors: mySectors.filter(
        sector => member.sectors?.includes(sector)
      )
    }))
    .filter(member => member.commonSectors.length > 0)
    .sort((a, b) =>
      b.commonSectors.length - a.commonSectors.length
    )
    .slice(0, 50);

  const members = await Promise.all(
    matching.map(async member => {

      let avatarUrl: string | undefined;

      if (member.avatar_path) {
        const { data } = await supabase.storage
          .from('kc-avatars')
          .createSignedUrl(member.avatar_path, 900);

        avatarUrl = data?.signedUrl;
      }

      return {
        ...member,
        avatarUrl
      };
    })
  );

  return (
    <main className="min-h-screen bg-[#071426] text-white">

      <header className="mx-auto max-w-5xl px-5 py-6">
        <h1 className="text-xl font-bold text-[#e5bb64]">
          KONGO CONNECT
        </h1>

        <p className="mt-2 text-2xl font-bold">
          Mon réseau professionnel
        </p>
      </header>

      <SocialNavigation />

      <div className="mx-auto max-w-5xl px-4 py-6">

        {error ? (
          <p role="alert" className="text-red-400">
            Impossible de charger les recommandations.
          </p>
        ) : (
          <NetworkMatches
            members={members}
            mySectors={mySectors}
          />
        )}

      </div>

    </main>
  );
}

export default function NetworkPage() {
  return (
    <Suspense fallback={<p>Chargement de votre réseau...</p>}>
      <NetworkContent />
    </Suspense>
  );
}

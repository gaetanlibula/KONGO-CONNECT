import GeneralFeed from '@/components/general-feed';
import AdvertisingZone from '@/components/advertising-zone';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import { COUNTRIES } from '@/lib/countries';
import SocialHeader from '@/components/social-header';
import LogoutButton from '@/components/logout-button';

async function MemberPageContent() {
  await connection();
  const user = await requireUser();
  const supabase = await createClient();

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('full_name, headline, city, country_code, avatar_path, cover_path, professional_roles')
    .eq('id', user.id)
    .maybeSingle();

  async function photoUrl(path?: string | null) {
    if (!path) return undefined;

    const { data } = await supabase.storage
      .from('kc-avatars')
      .createSignedUrl(path, 3600);

    return data?.signedUrl;
  }

  const [avatarUrl, coverUrl] = await Promise.all([
    photoUrl(profile?.avatar_path),
    photoUrl(profile?.cover_path)
  ]);


  const country = COUNTRIES.find(
    c => c[0] === profile?.country_code
  )?.[1];

  const location = [
    profile?.city,
    country
  ].filter(Boolean).join(' · ');

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <SocialHeader
        name={profile?.full_name || 'MON PROFIL'}
        profession={profile?.headline || ''}
        professionalRoles={profile?.professional_roles || []}
        location={location}
        avatarUrl={avatarUrl}
        coverUrl={coverUrl}
      />

      {error && (
        <p role="alert" className="mx-auto max-w-3xl px-4 py-3 text-red-400">
          Impossible de charger les informations du profil.
        </p>
      )}

      <>
  <AdvertisingZone />
  <GeneralFeed />
</>

      <div className="mx-auto max-w-3xl px-4 pb-8">
        <div className="rounded-2xl border border-white/10 bg-[#10243c] p-6">
          <h2 className="mb-4 text-xl font-semibold">Mon compte</h2>
          <p className="mb-4 text-sm text-emerald-400">
            ✓ Adresse e-mail confirmée
          </p>
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}

export default function MemberPage() {
  return (
    <Suspense fallback={<p>Chargement de KONGO CONNECT…</p>}>
      <MemberPageContent />
    </Suspense>
  );
}

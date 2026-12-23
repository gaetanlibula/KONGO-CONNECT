import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import ProfileForm from '@/components/profile-form';
import { UserRound, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

async function ProfileContent() {
  await connection();
  const user = await requireUser();
  const supabase = await createClient();

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('full_name, headline, country_code, city, sector, sectors, bio, directory_visible, avatar_path, cover_path, professional_roles')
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


  return (
    <main className="min-h-screen bg-[#071426] px-5 py-8 text-white">
      <div className="mx-auto max-w-2xl">
        <Link href="/profil"
          className="flex items-center gap-2 text-[#e5bb64]">
          <ArrowLeft size={20} />
          Retour au profil
        </Link>

        <div className="mt-8 rounded-3xl border border-white/10 bg-[#10243c] p-7">
          <div className="mb-6 flex items-center gap-4">
            <UserRound size={42} className="text-[#e5bb64]" />
            <div>
              <h1 className="text-2xl font-bold">
                Mon profil professionnel
              </h1>
              
            </div>
          </div>

          <p className="text-slate-300">{user.email}</p>

          {error || !profile ? (
            <p role="alert" className="mt-5 text-red-400">
              Impossible de charger votre profil.
              Veuillez réessayer.
            </p>
          ) : (
            <ProfileForm
              initialProfile={profile}
              userId={user.id}
              avatarUrl={avatarUrl}
              coverUrl={coverUrl}
            />
          )}
        </div>
      </div>
    </main>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<p>Chargement du profil…</p>}>
      <ProfileContent />
    </Suspense>
  );
}

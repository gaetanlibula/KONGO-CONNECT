import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import { COUNTRIES } from '@/lib/countries';
import { PROFESSIONAL_ROLES } from '@/lib/professional-roles';
import { ArrowLeft, Globe, Pencil, MapPin, Briefcase } from 'lucide-react';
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


  const country = COUNTRIES.find(
    c => c[0] === profile?.country_code
  )?.[1];

  const sectors: string[] = profile?.sectors?.length
    ? profile.sectors
    : profile?.sector ? [profile.sector] : [];

  return (
    <main className="min-h-screen bg-[#071426] px-5 py-8 text-white">
      <div className="mx-auto max-w-3xl">
        <Link href="/espace-membre"
          className="flex items-center gap-2 text-[#e5bb64]">
          <ArrowLeft size={20} />
          Retour au tableau de bord
        </Link>

        {error || !profile ? (
          <p role="alert" className="mt-8 text-red-400">
            Impossible de charger votre profil.
          </p>
        ) : (
          <div className="mt-7 overflow-hidden rounded-3xl border border-white/10 bg-[#10243c]">
            <div
              className="h-40 bg-gradient-to-r from-[#10243c] to-[#78602d] bg-cover bg-center sm:h-56"
              style={coverUrl ? {
                backgroundImage: `url("${coverUrl}")`
              } : undefined}
              role={coverUrl ? "img" : undefined}
              aria-label={coverUrl ? "Photo de couverture" : undefined}
            />

            <div className="px-7 pb-7">
              <div className="-mt-12 flex h-24 w-24 items-center justify-center rounded-full border-4 border-[#e5bb64] bg-[#071426]">
                {avatarUrl ? (
                  <div
                    role="img"
                    aria-label="Photo de profil"
                    className="h-full w-full rounded-full bg-cover bg-center"
                    style={{ backgroundImage: `url("${avatarUrl}")` }}
                  />
                ) : (
                  <Globe size={45} className="text-[#e5bb64]" />
                )}
              </div>

              <h1 className="mt-5 text-3xl font-bold">
                {profile.full_name || 'MON PROFIL'}
              </h1>

              <p className="mt-2 text-lg text-[#e5bb64]">
                {profile.headline || 'Profession non renseignée'}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {PROFESSIONAL_ROLES.filter(([code]) =>
                  profile.professional_roles?.includes(code)
                ).map(([code, label]) => (
                  <span
                    key={code}
                    className="rounded-full border border-[#e5bb64]/50 bg-[#071426] px-3 py-1 text-xs font-semibold uppercase text-[#e5bb64]"
                  >
                    {label}
                  </span>
                ))}
              </div>

              <p className="mt-3 flex items-center gap-2 text-slate-300">
                <MapPin size={18} />
                {[profile.city, country || profile.country_code]
                  .filter(Boolean).join(', ') || 'Lieu non renseigné'}
              </p>

              

              <Link href="/profil/modifier"
                className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]">
                <Pencil size={18} /> Modifier mon profil
              </Link>

              <section className="mt-7 border-t border-white/10 pt-6">
                <h2 className="flex items-center gap-2 text-xl font-semibold">
                  <Briefcase size={20} /> Secteurs d’activité
                </h2>
                <div className="mt-4 flex flex-wrap gap-2">
                  {sectors.length ? sectors.map(sector => (
                    <span key={sector}
                      className="rounded-full border border-[#e5bb64]/40 px-3 py-2 text-sm text-[#e5bb64]">
                      {sector}
                    </span>
                  )) : <p className="text-slate-400">Aucun secteur renseigné</p>}
                </div>
              </section>

              <section className="mt-7 border-t border-white/10 pt-6">
                <h2 className="text-xl font-semibold">À propos de moi</h2>
                <p className="mt-3 whitespace-pre-wrap text-slate-300">
                  {profile.bio || 'Biographie non renseignée'}
                </p>
              </section>

              <p className="mt-7 text-sm text-slate-400">
                {profile.directory_visible
                  ? 'Profil visible dans l’annuaire'
                  : 'Profil non visible dans l’annuaire'}
              </p>
            </div>
          </div>
        )}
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

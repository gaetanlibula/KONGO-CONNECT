import Link from 'next/link';
import { Users, Briefcase, MapPin, Search, UserRound } from 'lucide-react';

export type NetworkMember = {
  id: string;
  full_name: string;
  headline: string;
  city: string;
  country_code: string;
  sectors: string[] | null;
  commonSectors: string[];
  avatarUrl?: string;
};

export default function NetworkMatches({
  members,
  mySectors
}: {
  members: NetworkMember[];
  mySectors: string[];
}) {
  return (
    <div className="space-y-6">

      <section className="rounded-2xl border border-[#e5bb64]/30 bg-[#10243c] p-5">

        <h2 className="flex items-center gap-2 text-lg font-bold text-[#e5bb64]">
          <Briefcase size={23} />
          Mes secteurs d’activité
        </h2>

        <div className="mt-4 flex flex-wrap gap-2">
          {mySectors.map(sector => (
            <span
              key={sector}
              className="rounded-full bg-[#071426] px-3 py-2 text-sm text-[#e5bb64]"
            >
              {sector}
            </span>
          ))}
        </div>

        {!mySectors.length && (
          <Link href="/profil/modifier"
            className="mt-4 block text-[#e5bb64]">
            Renseigner mes secteurs
          </Link>
        )}

      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">

        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Users size={24} className="text-[#e5bb64]" />
          Professionnels compatibles
        </h2>

        <Link href="/recherche"
          className="flex items-center gap-2 rounded-xl bg-[#10243c] p-3 text-[#e5bb64]">
          <Search size={18} />
          Rechercher
        </Link>

      </div>

      <p className="text-sm text-slate-400">
        Membres ayant au moins un secteur en commun avec vous.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">

        {members.map(member => (

          <article key={member.id}
            className="rounded-2xl border border-white/10 bg-[#10243c] p-5">

            <div className="flex items-center gap-4">

              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#e5bb64] bg-[#071426]">

                {member.avatarUrl ? (
                  <img
                    src={member.avatarUrl}
                    alt={member.full_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserRound size={30} className="text-[#e5bb64]" />
                )}

              </div>

              <div className="min-w-0">
                <h3 className="break-words font-bold">
                  {member.full_name || 'Membre KONGO CONNECT'}
                </h3>

                <p className="text-sm text-[#e5bb64]">
                  {member.headline}
                </p>
              </div>

            </div>

            <p className="mt-3 flex items-center gap-2 text-sm text-slate-300">
              <MapPin size={16} />
              {member.city} · {member.country_code}
            </p>

            <p className="mt-4 text-sm font-semibold text-emerald-400">
              {member.commonSectors.length} secteur(s) en commun
            </p>

            <div className="mt-3 flex flex-wrap gap-2">

              {member.commonSectors.map(sector => (
                <span key={sector}
                  className="rounded-full border border-emerald-500/30 px-3 py-1 text-xs text-emerald-400">
                  {sector}
                </span>
              ))}

            </div>

          </article>

        ))}

      </div>

      {!members.length && (
        <div className="rounded-2xl bg-[#10243c] p-8 text-center">
          <Users size={40}
            className="mx-auto mb-4 text-[#e5bb64]" />

          <p>Aucun autre membre compatible trouvé actuellement.</p>

          <Link href="/recherche"
            className="mt-4 block text-[#e5bb64]">
            Découvrir les autres entrepreneurs
          </Link>
        </div>
      )}

    </div>
  );
}

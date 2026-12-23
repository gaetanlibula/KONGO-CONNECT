import Link from 'next/link';
import { PROFESSIONAL_ROLES } from '@/lib/professional-roles';
import {
  Search, Camera, Bell, Languages, Globe
} from 'lucide-react';
import SocialNavigation from '@/components/social-navigation';

export default function SocialHeader({
  name, profession, location, avatarUrl, coverUrl, professionalRoles = []
}: {
  name: string;
  profession: string;
  location: string;
  avatarUrl?: string;
  coverUrl?: string;
  professionalRoles?: string[];
}) {
  const initials = name.trim().split(/\s+/)
    .slice(0, 2).map(word => word[0]).join('').toUpperCase();

  return (
    <header className="bg-[#071426] text-white">

      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <Link href="/espace-membre"
          className="flex items-center gap-2 text-[#e5bb64]">
          <Globe size={27} />
          <span className="text-sm font-bold sm:text-xl">
            KONGO CONNECT
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link href="/recherche"
            aria-label="Rechercher des membres"
            className="flex items-center gap-2 rounded-full bg-[#10243c] px-3 py-2 text-sm text-slate-300 hover:bg-white/10">
            <Search size={18} /> Rechercher...
          </Link>
          <Bell size={20} className="text-[#e5bb64]" />
          <Link
            href="/langues"
            aria-label="Langues et outils vocaux"
            className="flex items-center gap-2 rounded-xl border border-[#e5bb64]/40 bg-[#10243c] px-3 py-2 text-[#e5bb64] hover:bg-white/10"
          >
            <Languages size={22} />
            <span className="text-xs font-semibold">
              Langues
            </span>
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#10243c] to-[#80612e]">

          {coverUrl && (
            <div
              role="img"
              aria-label="Photo de couverture"
              className="absolute inset-0 bg-cover bg-center"
              style={{ backgroundImage: `url("${coverUrl}")` }}
            />
          )}

          <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-black/20 to-[#071426]/90" />

          <Link
            href="/profil/modifier"
            aria-label="Modifier la photo de couverture"
            className="absolute right-3 top-3 z-20 rounded-xl bg-[#071426]/90 p-3 text-[#e5bb64]"
          >
            <Camera size={22} />
          </Link>

          <div className="relative flex flex-col items-center px-4 pb-7 pt-36 sm:pt-52">

            <div className="relative">
              <Link
                href="/profil"
                aria-label="Consulter mon profil"
                className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-[#e5bb64] bg-[#10243c] text-3xl font-bold text-[#e5bb64]"
              >
                {avatarUrl ? (
                  <span
                    role="img"
                    aria-label="Photo de profil"
                    className="absolute inset-0 bg-cover bg-center"
                    style={{ backgroundImage: `url("${avatarUrl}")` }}
                  />
                ) : initials || 'KC'}
              </Link>

              <Link
                href="/profil/modifier"
                aria-label="Modifier mon profil"
                className="absolute -right-7 bottom-0 flex items-center gap-1 rounded-full border border-[#071426] bg-[#e5bb64] px-3 py-1 text-xs font-bold text-[#071426]"
              >
                <Camera size={16} />
                Profil
              </Link>
            </div>

            <h1 className="mt-4 text-center text-xl font-bold text-white sm:text-2xl">
              {name || 'MON PROFIL'}
            </h1>

            <p className="mt-2 text-sm font-medium text-[#e5bb64]">
              {profession}
            </p>

            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {PROFESSIONAL_ROLES.filter(([code]) =>
                professionalRoles.includes(code)
              ).map(([code, label]) => (
                <span
                  key={code}
                  className="rounded-full border border-[#e5bb64]/50 bg-[#071426]/90 px-3 py-1 text-xs font-semibold uppercase text-[#e5bb64]"
                >
                  {label}
                </span>
              ))}
            </div>

            <p className="mt-2 text-center text-xs text-white sm:text-sm">
              {location}
            </p>

          </div>
        </div>
      </div>

      <SocialNavigation />
    </header>
  );
}

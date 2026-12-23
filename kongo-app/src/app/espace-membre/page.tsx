import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import LogoutButton from '@/components/logout-button';
import {
  UserRound, Users, BriefcaseBusiness, MessagesSquare,
  Video, Globe, Crown, Settings, Bell, House,
  Search, CirclePlus
} from 'lucide-react';

const modules = [
  { title: 'Mon profil', icon: UserRound },
  { title: 'Entrepreneurs', icon: Users },
  { title: 'Mes projets', icon: BriefcaseBusiness },
  { title: 'Messagerie', icon: MessagesSquare },
  { title: 'Vidéos', icon: Video },
  { title: 'Communautés', icon: Globe },
  { title: 'Premium', icon: Crown },
  { title: 'Paramètres', icon: Settings },
];

async function MemberPageContent() {
  await connection();
  const user = await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] pb-28 text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#071426]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <div className="flex items-center gap-3">
            <Globe className="text-[#e5bb64]" size={32} />
            <span className="text-xl font-bold text-[#e5bb64]">
              KONGO CONNECT
            </span>
          </div>
          <Bell size={23} className="text-[#e5bb64]" />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-8">
        <div className="mb-8 rounded-3xl border border-[#e5bb64]/30 bg-[#10243c] p-7">
          
          <h1 className="mt-4 text-3xl font-bold">
            Bienvenue sur KONGO CONNECT !
          </h1>
          <p className="mt-3 text-slate-300">
            {user.email}
          </p>
          <p className="mt-5 text-lg text-[#e5bb64]">
            Connectons les entrepreneurs africains.
          </p>
        </div>

        <h2 className="mb-5 text-xl font-semibold">
          Votre espace professionnel
        </h2>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {modules.map(({ title, icon: Icon }) => title === 'Mon profil' ? (
            <Link key={title} href="/profil"
              className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-[#e5bb64]/40 bg-[#10243c] p-6 text-center hover:border-[#e5bb64]">
              <Icon size={32} className="text-[#e5bb64]" />
              <span className="font-medium">{title}</span>
              <span className="text-xs text-emerald-400">Modifier mon profil</span>
            </Link>
          ) : (
            <div key={title}
              className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-white/10 bg-[#10243c] p-6 text-center">
              <Icon size={32} className="text-[#e5bb64]" />
              <span className="font-medium">{title}</span>
              <span className="text-xs text-slate-400">
                En préparation
              </span>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-white/10 bg-[#10243c] p-6">
          <h2 className="mb-4 text-xl font-semibold">Mon compte</h2>
          <p className="mb-4 text-sm text-emerald-400">
              ✓ Adresse e-mail confirmée
            </p>
            <LogoutButton />
        </div>
      </div>

      <nav aria-label="Navigation à venir"
        className="fixed bottom-0 left-0 right-0 border-t border-white/10 bg-[#10243c]">
        <div className="mx-auto flex max-w-3xl justify-around py-4 text-xs text-[#e5bb64]">
          {[
            { label: 'Accueil', icon: House },
            { label: 'Découvrir', icon: Search },
            { label: 'Publier', icon: CirclePlus },
            { label: 'Messages', icon: MessagesSquare },
            { label: 'Profil', icon: UserRound },
           ].map(({ label, icon: Icon }) => label === 'Profil' || label === 'Accueil' ? (
            <Link key={label}
              href={label === 'Profil' ? '/profil' : '/espace-membre'}
              className="flex flex-col items-center gap-2">
              <Icon size={23} />
              <span>{label}</span>
            </Link>
          ) : (
            <div key={label} className="flex flex-col items-center gap-2">
              <Icon size={23} />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </nav>
    </main>
  );
}

export default function MemberPage() {
  return (
    <Suspense fallback={<p>Vérification de votre connexion…</p>}>
      <MemberPageContent />
    </Suspense>
  );
}

import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import InvestorSearch from '@/components/investor-search';
import { Handshake } from 'lucide-react';

async function InvestorsContent() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('sectors, sector, country_code')
    .eq('id', user.id)
    .maybeSingle();

  const sectors: string[] = profile?.sectors?.length
    ? profile.sectors
    : profile?.sector ? [profile.sector] : [];

  return (
    <main className="min-h-screen bg-[#071426] text-white">

      <header className="mx-auto max-w-5xl px-5 py-6">
        <h1 className="text-xl font-bold text-[#e5bb64]">
          KONGO CONNECT
        </h1>

        <h2 className="mt-4 flex items-center gap-3 text-2xl font-bold">
          <Handshake size={30} className="text-[#e5bb64]" />
          Trouver un investisseur
        </h2>

        <p className="mt-3 text-sm text-slate-300">
          Découvrez les membres qui déclarent une activité
          d’investissement.
        </p>
      </header>

      <SocialNavigation />

      <div className="mx-auto max-w-5xl px-4 py-6">

        {error && (
          <p role="alert" className="mb-4 text-red-400">
            Vos préférences professionnelles n’ont pas pu être chargées.
          </p>
        )}

        <InvestorSearch
          sectors={sectors}
          country={profile?.country_code || ''}
        />

      </div>

    </main>
  );
}

export default function InvestorsPage() {
  return (
    <Suspense fallback={<p>Chargement des investisseurs...</p>}>
      <InvestorsContent />
    </Suspense>
  );
}

import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import DirectorySearch from '@/components/directory-search';
import { ArrowLeft, Users } from 'lucide-react';
import Link from 'next/link';

async function SearchContent() {
  await connection();
  await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] px-4 py-6 text-white">

      <div className="mx-auto max-w-5xl">

        <Link href="/espace-membre"
          className="flex items-center gap-2 text-[#e5bb64]">
          <ArrowLeft size={20} />
          Retour à l’accueil
        </Link>

        <h1 className="mb-2 mt-7 flex items-center gap-3 text-2xl font-bold">
          <Users className="text-[#e5bb64]" />
          Réseau professionnel
        </h1>

        <p className="mb-6 text-slate-400">
          Trouvez des entrepreneurs par nom, pays ou secteur d’activité.
        </p>

        <DirectorySearch />

      </div>

    </main>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<p>Chargement du réseau...</p>}>
      <SearchContent />
    </Suspense>
  );
}

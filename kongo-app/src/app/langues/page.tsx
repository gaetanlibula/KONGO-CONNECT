import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import LanguageTools from '@/components/language-tools';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

async function LanguagesContent() {
  await connection();
  await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] p-5 text-white">

      <div className="mx-auto max-w-2xl">

        <Link
          href="/espace-membre"
          className="mb-6 flex items-center gap-2 text-[#e5bb64]"
        >
          <ArrowLeft size={20} />
          Retour à l’accueil
        </Link>

        <LanguageTools />

      </div>

    </main>
  );
}

export default function LanguagesPage() {
  return (
    <Suspense fallback={<p>Chargement des langues...</p>}>
      <LanguagesContent />
    </Suspense>
  );
}

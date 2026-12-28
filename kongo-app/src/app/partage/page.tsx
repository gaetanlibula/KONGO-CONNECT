import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import KongoShare from '@/components/kongo-share';

async function ShareContent() {
  await connection();
  await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <header className="mx-auto max-w-5xl p-6">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO PARTAGE
        </h1>
      </header>
      <SocialNavigation />
      <div className="mx-auto max-w-5xl p-4">
        <KongoShare />
      </div>
    </main>
  );
}

export default function SharePage() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <ShareContent />
    </Suspense>
  );
}

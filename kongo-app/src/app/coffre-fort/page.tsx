import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import VaultSharing from '@/components/vault-sharing';

async function Content() {
  await connection();
  const user=await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] text-white">

      <SocialNavigation/>

      <div className="mx-auto max-w-5xl space-y-5 p-5">

        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO COFFRE-FORT
        </h1>

        <VaultSharing userId={user.id}/>

      </div>

    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Chargement sécurisé...</p>}>
      <Content/>
    </Suspense>
  );
}

import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import ServiceRequests from '@/components/service-requests';

async function Content() {
  await connection();
  const user = await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <SocialNavigation />
      <div className="mx-auto max-w-5xl p-4">
        <ServiceRequests mode="descente" userId={user.id} />
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <Content />
    </Suspense>
  );
}

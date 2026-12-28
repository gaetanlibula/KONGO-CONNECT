import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import MyProjects from '@/components/my-projects';

async function Content() {
  await connection();
  const user = await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <header className="mx-auto max-w-3xl p-5">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO CONNECT
        </h1>
      </header>

      <SocialNavigation />

      <div className="mx-auto max-w-3xl p-4">
        <MyProjects userId={user.id} />
      </div>
    </main>
  );
}

export default function MyProjectsPage() {
  return (
    <Suspense fallback={<p>Chargement des projets...</p>}>
      <Content />
    </Suspense>
  );
}

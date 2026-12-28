import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import ProjectForm from '@/components/project-form';

async function Content() {
  await connection();
  await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <header className="mx-auto max-w-3xl p-5">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO CONNECT
        </h1>
      </header>

      <SocialNavigation />

      <div className="mx-auto max-w-3xl p-4">
        <Link href="/publier/mes-projets"
          className="mb-5 flex justify-center rounded-xl border border-[#e5bb64] bg-[#10243c] p-3 font-bold text-[#e5bb64]">
          Consulter mes projets
        </Link>
        <ProjectForm />
      </div>
    </main>
  );
}

export default function PublishPage() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <Content />
    </Suspense>
  );
}

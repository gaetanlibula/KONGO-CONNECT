import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import Messaging from '@/components/messaging';

async function MessagesContent() {
  await connection();
  const user = await requireUser();

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <header className="mx-auto max-w-5xl px-5 py-6">
        <h1 className="text-xl font-bold text-[#e5bb64]">
          KONGO CONNECT
        </h1>
        <p className="mt-2 text-2xl font-bold">Messagerie</p>
      </header>
      <SocialNavigation />
      <div className="mx-auto max-w-5xl px-4 py-6">
        <Messaging userId={user.id} />
      </div>
    </main>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <MessagesContent />
    </Suspense>
  );
}

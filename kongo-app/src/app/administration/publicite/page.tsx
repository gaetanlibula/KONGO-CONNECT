import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireUser, createClient } from '@/lib/auth-server';
import AdvertisingAdmin from '@/components/advertising-admin';

async function Content() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const { data: role, error: roleError } = await supabase
    .from('account_roles')
    .select('role')
    .eq('user_id', user.id)
    .in('role', ['principal_admin', 'admin'])
    .limit(1)
    .maybeSingle();

  if (roleError || !role) notFound();

  const { data, error } = await supabase
    .from('advertising_campaigns')
    .select('id,advertiser,title,status,starts_at,ends_at')
    .order('created_at', { ascending: false })
    .limit(100);

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <div className="mx-auto max-w-5xl space-y-5 p-5">

        <Link href="/administration" className="text-[#e5bb64]">
          Retour à l'administration
        </Link>

        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO CONNECT — Publicité
        </h1>

        {error ? (
          <p>Chargement impossible.</p>
        ) : (
          <AdvertisingAdmin
            userId={user.id}
            campaigns={data || []}
          />
        )}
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

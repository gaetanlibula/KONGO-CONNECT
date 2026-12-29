import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import CertificationCenter from '@/components/certification-center';

async function Content() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const {data} = await supabase
    .from('account_roles')
    .select('role')
    .eq('user_id',user.id)
    .maybeSingle();

  const admin = ['principal_admin','admin']
    .includes(data?.role || '');

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <SocialNavigation/>

      <div className="mx-auto max-w-5xl space-y-5 p-5">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO CERTIFICATION
        </h1>

        <CertificationCenter userId={user.id} admin={admin}/>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <Content/>
    </Suspense>
  );
}

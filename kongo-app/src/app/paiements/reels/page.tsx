import { Suspense } from 'react';
import { connection } from 'next/server';
import { requireUser,createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';
import LivePayments from '@/components/live-payments';

async function Content(){

  await connection();

  const user=await requireUser();
  const supabase=await createClient();

  const {data}=await supabase.from('account_roles')
    .select('role')
    .eq('user_id',user.id)
    .maybeSingle();

  return (
    <main className="min-h-screen bg-[#071426] text-white">

      <SocialNavigation/>

      <div className="mx-auto max-w-5xl space-y-5 p-5">

        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO CONNECT — Paiements réels
        </h1>

        <LivePayments
          userId={user.id}
          principal={data?.role==='principal_admin'}
        />

      </div>

    </main>
  );
}

export default function Page(){
  return (
    <Suspense fallback={<p>Chargement...</p>}>
      <Content/>
    </Suspense>
  );
}

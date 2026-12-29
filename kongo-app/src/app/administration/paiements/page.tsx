import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireUser, createClient } from '@/lib/auth-server';
import ManualPaymentAdmin from '@/components/manual-payment-admin';

async function Content() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const { data: role, error: roleError } = await supabase
    .from('account_roles')
    .select('role')
    .eq('user_id', user.id)
    .eq('role', 'principal_admin')
    .maybeSingle();

  if (roleError || !role) notFound();

  const { data, error } = await supabase
    .from('payment_orders')
    .select(
      'id,purpose,amount,currency,status,manual_test_checkout_url,manual_test_verified_at,manual_test_reported_reference,optgateway_test_session_id,optgateway_test_confirmed_at'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <div className="mx-auto max-w-5xl space-y-5 p-5">

        <Link href="/administration" className="text-[#e5bb64]">
          Retour a l'administration
        </Link>

        <h1 className="text-2xl font-bold text-[#e5bb64]">
          Administration des paiements
        </h1>

        <p className="text-slate-300">
          Mode Test. Aucun abonnement payant reel ne sera active.
        </p>

        {error ? (
          <p>Impossible de charger les commandes.</p>
        ) : (
          <ManualPaymentAdmin orders={data || []} />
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

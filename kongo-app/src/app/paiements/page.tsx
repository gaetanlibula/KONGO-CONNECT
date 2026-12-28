import { Suspense } from 'react';
import { connection } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireUser, createClient } from '@/lib/auth-server';
import SocialNavigation from '@/components/social-navigation';

const labels: Record<string,string> = {
  pending: 'En attente de paiement',
  paid: 'Payé',
  cancelled: 'Annulé',
  failed: 'Échec',
  refunded: 'Remboursé'
};

async function acceptQuote(formData: FormData) {
  'use server';

  await requireUser();
  const supabase = await createClient();

  if (formData.get('confirm') !== 'on') {
    throw new Error('Acceptation non confirmée.');
  }

  const {error} = await supabase.rpc('accept_descent_quote',{
    request_uuid:String(formData.get('id') || '')
  });

  if (error) throw new Error('Devis indisponible.');

  revalidatePath('/paiements');
  revalidatePath('/descente');
}

async function requestPremium(formData: FormData) {
  'use server';

  await requireUser();
  const supabase = await createClient();

  if (formData.get('confirm') !== 'on') {
    throw new Error('Demande non confirmée.');
  }

  const {error} = await supabase.rpc('create_premium_payment_order',{
    plan_uuid:String(formData.get('id') || '')
  });

  if (error) throw new Error('Offre indisponible.');

  revalidatePath('/paiements');
}

async function Content() {
  await connection();

  const user = await requireUser();
  const supabase = await createClient();

  const [plans,quotes,orders] = await Promise.all([
    supabase.from('premium_plans')
      .select('id,label,period_months,amount,currency')
      .eq('active',true),

    supabase.from('descent_requests')
      .select('id,subject,quote_amount,quote_currency')
      .eq('requester_id',user.id)
      .eq('status','quote_ready'),

    supabase.from('payment_orders')
      .select('id,purpose,amount,currency,status,created_at')
      .eq('payer_id',user.id)
      .order('created_at',{ascending:false})
  ]);

  return (
    <main className="min-h-screen bg-[#071426] text-white">
      <SocialNavigation />

      <div className="mx-auto max-w-5xl space-y-4 p-5">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO CONNECT — Paiements
        </h1>

        <p className="rounded-xl bg-[#10243c] p-4 text-slate-300">
          Le système d’encaissement est en préparation.
          Aucun prélèvement automatique n’est effectué.
        </p>

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 font-bold text-[#e5bb64]">
            Offres Premium
          </h2>

          {plans.error && <p>Chargement impossible.</p>}

          {!plans.error && !plans.data?.length && (
            <p>Les offres seront disponibles après validation des tarifs.</p>
          )}

          {(plans.data || []).map(plan=>(
            <form key={plan.id} action={requestPremium}
              className="mb-3 space-y-3 rounded-xl bg-[#071426] p-4">

              <input type="hidden" name="id" value={plan.id}/>

              <h3 className="font-bold">{plan.label}</h3>

              <p>{plan.amount} {plan.currency} / {plan.period_months} mois</p>

              <label className="flex gap-2">
                <input type="checkbox" name="confirm" required/>
                Je confirme ma demande.
              </label>

              <button className="rounded-xl bg-[#e5bb64] p-3 text-[#071426]">
                Préparer ma demande de paiement
              </button>
            </form>
          ))}
        </section>

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 font-bold text-[#e5bb64]">
            Devis KONGO DESCENTE
          </h2>

          {quotes.error && <p>Chargement impossible.</p>}

          {!quotes.error && !quotes.data?.length && (
            <p>Aucun devis disponible.</p>
          )}

          {(quotes.data || []).map(quote=>(
            <form key={quote.id} action={acceptQuote}
              className="mb-3 space-y-3 rounded-xl bg-[#071426] p-4">

              <input type="hidden" name="id" value={quote.id}/>

              <h3 className="font-bold">{quote.subject}</h3>

              <p>{quote.quote_amount} {quote.quote_currency}</p>

              <label className="flex gap-2">
                <input required name="confirm" type="checkbox"/>
                J’accepte le montant du devis.
              </label>

              <button className="rounded-xl bg-[#e5bb64] p-3 text-[#071426]">
                Accepter le devis
              </button>
            </form>
          ))}
        </section>

        <section className="rounded-2xl bg-[#10243c] p-5">
          <h2 className="mb-4 font-bold text-[#e5bb64]">
            Historique des paiements
          </h2>

          {orders.error && <p>Chargement impossible.</p>}

          {!orders.error && !orders.data?.length && (
            <p>Aucune opération enregistrée.</p>
          )}

          {(orders.data || []).map(order=>(
            <article key={order.id}
              className="mb-3 rounded-xl bg-[#071426] p-4">

              <h3 className="font-bold">
                {order.purpose==='premium'?'KONGO PREMIUM':'KONGO DESCENTE'}
              </h3>

              <p className="mt-2 text-xl text-[#e5bb64]">
                {order.amount} {order.currency}
              </p>

              <p>{labels[order.status] || order.status}</p>

              <p className="text-xs text-slate-400">
                {new Date(order.created_at).toLocaleString('fr-FR')}
              </p>
            </article>
          ))}
        </section>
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

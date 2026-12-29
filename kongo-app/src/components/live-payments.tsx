'use client';

import { useState,useEffect,useCallback,type FormEvent } from 'react';
import { createClient } from '@/lib/supabase';
import Link from 'next/link';
import { ShieldCheck,CreditCard,CheckCircle } from 'lucide-react';

type Order = {
  id:string;
  payer_id:string;
  purpose:string;
  amount:number;
  currency:string;
  status:string;
};

type Payment = {
  order_id:string;
  payer_id:string;
  reference:string;
  amount:number;
  currency:string;
  period_months:number|null;
  checkout_url:string|null;
  link_expires_at:string|null;
  provider_transaction_id:string|null;
  confirmed_at:string|null;
};

const panel =
  'space-y-4 rounded-2xl bg-[#10243c] p-5';

const field =
  'w-full rounded-xl bg-[#071426] p-3';

const button =
  'rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-40';

function AdminPayment({
  payment,enabled,reload
}:{
  payment:Payment;
  enabled:boolean;
  reload:()=>Promise<void>;
}) {
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');

  async function assign(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const form=new FormData(e.currentTarget);

    setBusy(true);

    try {
      const {error}=await createClient().rpc(
        'kc_live_assign_link',{
          p_order:payment.order_id,
          p_url:String(form.get('url')||'').trim(),
          p_confirm:form.get('confirm')==='on'
        }
      );

      if (error) throw error;

      setMessage('Lien individuel enregistré.');
      await reload();
    } catch {
      setMessage('Lien refusé. Vérifiez le mode réel et les informations.');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const form=new FormData(e.currentTarget);
    setBusy(true);

    try {
      const {error}=await createClient().rpc(
        'kc_live_confirm_payment',{
          p_order:payment.order_id,
          p_reference:String(form.get('reference')||'').trim(),
          p_transaction:String(form.get('transaction')||'').trim(),
          p_amount:Number(form.get('amount')),
          p_currency:String(form.get('currency')||'').trim().toUpperCase(),
          p_verified:form.get('verified')==='on'
        }
      );

      if (error) throw error;

      setMessage('Paiement réel confirmé.');
      await reload();

    } catch {
      setMessage('Rapprochement refusé. Vérifiez les données marchandes.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="space-y-4 rounded-xl border border-white/10 bg-[#071426] p-4">

      <h3 className="text-xl font-bold text-[#e5bb64]">
        {payment.amount} {payment.currency}
      </h3>

      <p className="break-all text-sm">
        Référence : {payment.reference}
      </p>

      <p className="text-sm text-slate-400">
        {payment.period_months
          ? `KONGO PREMIUM - ${payment.period_months} mois`
          : 'KONGO DESCENTE'}
      </p>

      {payment.confirmed_at?(
        <p className="flex items-center gap-2 text-green-400">
          <CheckCircle size={20}/>
          Paiement réel confirmé
        </p>
      ):!payment.checkout_url?(
        <form onSubmit={assign} className="space-y-3">

          <p className="text-sm text-slate-300">
            Créer un lien pour un seul client en mode Live,
            avec la référence et le montant exacts ci-dessus.
          </p>

          <input
            type="url"
            name="url"
            required
            placeholder="Lien OPTGateway Live"
            className={field}/>

          <label className="flex items-start gap-2 text-sm">

            <input type="checkbox" name="confirm" required/>

            Je confirme que le lien appartient au compte
            marchand KONGO CONNECT en mode Live et correspond
            exactement à cette demande.

          </label>

          <button
            disabled={busy||!enabled}
            className={button}>

            Attribuer le lien réel

          </button>

        </form>
      ):(
        <form onSubmit={confirm} className="space-y-3">

          <p className="text-[#e5bb64]">
            Vérification du paiement dans OPTGateway
          </p>

          <a href="https://pay.optgateway.com/dashboard"
            target="_blank" rel="noopener noreferrer"
            className="inline-block text-slate-300 underline">

            Ouvrir le tableau de bord marchand

          </a>

          <input
            name="reference"
            required
            placeholder="Référence exacte du paiement"
            className={field}/>

          <input
            name="transaction"
            required
            placeholder="Identifiant unique de transaction"
            className={field}/>

          <input
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            required
            placeholder="Montant marchand confirmé"
            className={field}/>

          <select name="currency" required className={field}>
            <option value="">Devise confirmée</option>
            <option value="USD">USD</option>
            <option value="CDF">CDF</option>
          </select>

          <label className="flex items-start gap-2 text-sm">

            <input name="verified" type="checkbox" required/>

            J'ai vérifié indépendamment dans le tableau de bord
            Live le paiement réussi, son identifiant, sa référence,
            son montant et sa devise.

          </label>

          <button disabled={busy} className={button}>
            Confirmer le paiement réel
          </button>

        </form>
      )}

      {message&&<p role="status">{message}</p>}

    </article>
  );
}

export default function LivePayments({
  userId,principal
}:{
  userId:string;
  principal:boolean;
}) {

  const [enabled,setEnabled] = useState(false);
  const [orders,setOrders] = useState<Order[]>([]);
  const [payments,setPayments] = useState<Payment[]>([]);
  const [validUntil,setValidUntil] = useState<string|null>(null);
  const [consent,setConsent] = useState(false);
  const [confirmedOrders,setConfirmedOrders] =
    useState<Record<string,boolean>>({});
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [loading,setLoading] = useState(true);

  const load=useCallback(async()=>{

    const db=createClient();

    const [settings,o,p,e]=await Promise.all([

      db.from('live_payment_settings')
        .select('enabled').eq('singleton',true).maybeSingle(),

      db.from('payment_orders')
        .select('id,payer_id,purpose,amount,currency,status')
        .eq('payer_id',userId)
        .order('created_at',{ascending:false})
        .limit(100),

      db.from('live_payment_requests')
        .select('*')
        .order('created_at',{ascending:false})
        .limit(200),

      db.from('premium_entitlements')
        .select('valid_until')
        .eq('user_id',userId)
        .maybeSingle()
    ]);

    if (settings.error||o.error||p.error||e.error) {
      setMessage('Chargement incomplet des paiements.');
    }

    setEnabled(settings.data?.enabled===true);
    setOrders(o.data||[]);
    setPayments(p.data||[]);
    setValidUntil(e.data?.valid_until||null);

    setLoading(false);

  },[userId]);

  useEffect(()=>{
    void load();
  },[load]);

  async function changeMode(value:boolean) {

    if (!principal||busy||value&&!consent) return;

    setBusy(true);

    try {
      const {error}=await createClient().rpc(
        'kc_live_set_enabled',{
          p_enabled:value,
          p_confirm:consent
        }
      );

      if (error) throw error;

      setConsent(false);
      setMessage(value
        ?'Demandes de paiement réel ouvertes.'
        :'Nouvelles demandes de paiement réel suspendues.');

      await load();

    } catch {
      setMessage('Modification du mode refusée.');
    } finally {
      setBusy(false);
    }
  }

  async function request(orderId:string) {

    if (busy||!enabled||!confirmedOrders[orderId]) return;
    setBusy(true);

    try {
      const {error}=await createClient().rpc(
        'kc_live_request',{
          p_order:orderId,
          p_confirm:true
        }
      );

      if (error) throw error;

      setMessage('Demande réelle transmise. Attendez votre lien individuel.');
      await load();

    } catch {
      setMessage('Demande de paiement non disponible.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p>Chargement...</p>;

  return (
    <div className="space-y-5">

      <section className={panel}>

        <h2 className="flex items-center gap-2 font-bold text-[#e5bb64]">
          <ShieldCheck/> Paiements sécurisés
        </h2>

        <p className={enabled?'text-green-400':'text-amber-400'}>
          {enabled
            ?'Demandes de paiement réel ouvertes'
            :'Paiements réels désactivés'}
        </p>

        <p className="text-sm text-slate-300">
          Aucun renouvellement ni prélèvement automatique.
          Les frais éventuels sont affichés par OPTGateway.
        </p>

        <Link href="/paiements" className="text-[#e5bb64]">
          Offres Premium et devis KONGO DESCENTE
        </Link>

      </section>

      <section className={panel}>

        <h2 className="font-bold text-[#e5bb64]">
          Mon abonnement Premium
        </h2>

        {validUntil&&Date.parse(validUntil)>Date.now()?(
          <p className="text-green-400">
            Accès Premium actif jusqu'au{' '}
            {new Date(validUntil).toLocaleDateString('fr-FR')}
          </p>
        ):(
          <p>Aucun accès Premium actif.</p>
        )}

      </section>

      {message&&<p role="status" className={panel}>{message}</p>}

      <section className={panel}>

        <h2 className="font-bold text-[#e5bb64]">
          Mes paiements réels
        </h2>

        {!orders.length&&<p>Aucune demande disponible.</p>}

        {orders.map(o=>{

          const p=payments.find(x=>x.order_id===o.id);

          return (
            <article key={o.id}
              className="space-y-3 rounded-xl bg-[#071426] p-4">

              <h3 className="font-bold">
                {o.purpose==='premium'?'KONGO PREMIUM':'KONGO DESCENTE'}
              </h3>

              <p className="text-xl text-[#e5bb64]">
                {o.amount} {o.currency}
              </p>

              {p?.confirmed_at&&o.status==='paid'?(
                <p className="text-green-400">Paiement confirmé</p>
              ):p?.checkout_url?(
                <>

                  <p className="break-all text-sm">
                    Référence : {p.reference}
                  </p>

                  {enabled&&o.status==='pending'
                    &&p.link_expires_at
                    &&Date.parse(p.link_expires_at)>Date.now()?(
                    <a
                      href={p.checkout_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={button+' inline-block'}>

                      <span className="flex items-center gap-2">
                        <CreditCard size={20}/>
                        Payer avec OPTGateway
                      </span>

                    </a>
                  ):(
                    <p>Lien expiré ou temporairement indisponible.</p>
                  )}

                  <p className="text-sm text-slate-400">
                    Si vous avez déjà payé, attendez la confirmation
                    administrative. Ne payez pas une deuxième fois.
                  </p>

                </>
              ):p?(
                <p>En attente de l'attribution du lien de paiement.</p>
              ):o.status==='pending'?(
                <>

                  <label className="flex items-start gap-2 text-sm">

                    <input
                      type="checkbox"
                      checked={confirmedOrders[o.id]||false}
                      onChange={e=>setConfirmedOrders(old=>({
                        ...old,[o.id]:e.target.checked
                      }))}/>

                    Je souhaite préparer un paiement réel
                    pour ce montant.

                  </label>

                  <button
                    disabled={busy||!enabled||!confirmedOrders[o.id]}
                    onClick={()=>request(o.id)}
                    className={button}>

                    Demander un lien de paiement réel

                  </button>

                </>
              ):(
                <p>{o.status}</p>
              )}

            </article>
          );
        })}

      </section>

      {principal&&(
        <>

          <section className={panel}>

            <h2 className="font-bold text-[#e5bb64]">
              Configuration par l'administrateur principal
            </h2>

            {enabled?(
              <button disabled={busy}
                onClick={()=>changeMode(false)}
                className="rounded-xl bg-red-700 p-3 font-bold text-white">

                Suspendre les nouvelles demandes réelles

              </button>
            ):(
              <>

                <label className="flex items-start gap-2 text-sm">

                  <input type="checkbox"
                    checked={consent}
                    onChange={e=>setConsent(e.target.checked)}/>

                  Je confirme que le compte marchand OPTGateway
                  a été vérifié, que le mode Live est ouvert et
                  que les conditions des encaissements réels
                  ont été contrôlées.

                </label>

                <button
                  className={button}
                  disabled={busy||!consent}
                  onClick={()=>changeMode(true)}>

                  Autoriser les demandes de paiement réel

                </button>

              </>
            )}

          </section>

          <section className={panel}>

            <h2 className="font-bold text-[#e5bb64]">
              Rapprochement des paiements réels
            </h2>

            {!payments.length&&<p>Aucun paiement réel demandé.</p>}

            {payments.map(payment=>(
              <AdminPayment key={payment.order_id}
                payment={payment}
                enabled={enabled}
                reload={load}/>
            ))}

          </section>

        </>
      )}

    </div>
  );
}

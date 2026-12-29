'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';

type Order = {
  id: string;
  purpose: string;
  amount: number | string;
  currency: string;
  status: string;
  manual_test_checkout_url: string | null;
  manual_test_verified_at: string | null;
  manual_test_reported_reference: string | null;
  optgateway_test_session_id: string | null;
  optgateway_test_confirmed_at: string | null;
};

export default function ManualPaymentAdmin({
  orders
}: {
  orders: Order[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  async function submit(
    event: FormEvent<HTMLFormElement>,
    order: Order,
    kind: 'link' | 'verify'
  ) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);

    setBusy(order.id);
    setMessage('');

    try {
      const supabase = createClient();

      const result = kind === 'link'
        ? await supabase.rpc('kc_assign_manual_test_link', {
            p_order: order.id,
            p_url: String(form.get('url') || '').trim()
          })
        : await supabase.rpc('kc_verify_manual_test_payment', {
            p_order: order.id,
            p_reference: String(form.get('reference') || '').trim(),
            p_amount: Number(form.get('amount')),
            p_currency: String(form.get('currency') || '')
          });

      if (result.error || result.data !== true) {
        setMessage('Operation refusee. Verifiez la commande et les informations.');
        return;
      }

      setMessage(
        kind === 'link'
          ? 'Lien de paiement associe.'
          : 'Paiement de test confirme manuellement.'
      );

      router.refresh();

    } catch {
      setMessage('Operation indisponible.');

    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {message && (
        <p role="status" className="rounded-xl bg-[#10243c] p-4">
          {message}
        </p>
      )}

      {!orders.length && <p>Aucune commande.</p>}

      {orders.map(order => {
        const verified = Boolean(
          order.manual_test_verified_at ||
          order.optgateway_test_confirmed_at
        );

        return (
          <article
            key={order.id}
            className="space-y-4 rounded-2xl bg-[#10243c] p-5"
          >
            <h2 className="font-bold text-[#e5bb64]">
              {order.purpose === 'premium'
                ? 'KONGO PREMIUM'
                : 'KONGO DESCENTE'}
            </h2>

            <p className="text-2xl font-bold">
              {order.amount} {order.currency}
            </p>

            <p className="break-all text-xs text-slate-400">
              Commande : {order.id}
            </p>

            {verified ? (
              <p className="text-green-400">
                Simulation confirmee. Aucun encaissement reel.
              </p>
            ) : order.status !== 'pending' ? (
              <p>{order.status}</p>
            ) : order.manual_test_checkout_url ? (
              <>
                <a
                  href={order.manual_test_checkout_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#e5bb64] underline"
                >
                  Consulter le lien OPTGateway
                </a>

                <form
                  onSubmit={event => submit(event, order, 'verify')}
                  className="space-y-3"
                >
                  <p className="font-semibold">
                    Verification du tableau marchand
                  </p>

                  <input
                    name="reference"
                    required
                    defaultValue={order.manual_test_reported_reference || ''}
                    placeholder="Reference OPTGateway"
                    className="w-full rounded-lg bg-[#071426] p-3"
                  />

                  <input
                    name="amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="Montant recu hors frais"
                    className="w-full rounded-lg bg-[#071426] p-3"
                  />

                  <select
                    name="currency"
                    required
                    defaultValue=""
                    className="w-full rounded-lg bg-[#071426] p-3"
                  >
                    <option value="" disabled>Devise verifiee</option>
                    <option value="USD">USD</option>
                    <option value="CDF">CDF</option>
                  </select>

                  <label className="flex gap-2">
                    <input type="checkbox" required />
                    Transaction verifiee dans OPTGateway, mode Test.
                  </label>

                  <button
                    disabled={Boolean(busy)}
                    className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-50"
                  >
                    Confirmer la simulation
                  </button>
                </form>
              </>
            ) : order.optgateway_test_session_id ? (
              <p>Session API de test deja creee.</p>
            ) : (
              <form
                onSubmit={event => submit(event, order, 'link')}
                className="space-y-3"
              >
                <input
                  name="url"
                  type="url"
                  required
                  placeholder="Lien individuel OPTGateway Test"
                  className="w-full rounded-lg bg-[#071426] p-3"
                />

                <button
                  disabled={Boolean(busy)}
                  className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-50"
                >
                  Associer le lien
                </button>
              </form>
            )}
          </article>
        );
      })}
    </div>
  );
}

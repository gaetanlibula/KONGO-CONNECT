'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { createClient } from '@/lib/supabase';

type Mission = {
  id: string;
  subject: string;
  location: string;
  details: string;
  status: string;
  quote_amount: number | null;
  quote_currency: string | null;
};

const labels: Record<string, string> = {
  submitted: 'Demande envoyée',
  reviewing: 'En cours d’étude',
  quote_ready: 'Devis disponible',
  quote_accepted: 'Devis accepté — paiement en attente',
  closed: 'Clôturée',
  cancelled: 'Annulée'
};

export default function ServiceRequests({
  mode, userId
}: {
  mode: 'descente' | 'premium';
  userId: string;
}) {
  const [supabase] = useState(() => createClient());
  const [subject, setSubject] = useState('');
  const [location, setLocation] = useState('');
  const [details, setDetails] = useState('');
  const [missions, setMissions] = useState<Mission[]>([]);
  const [requested, setRequested] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const load = useCallback(async () => {
    if (mode === 'premium') {
      const { data, error } = await supabase
        .from('premium_requests')
        .select('requester_id')
        .eq('requester_id', userId)
        .maybeSingle();

      if (error) {
        setStatus('Chargement impossible.');
        return;
      }

      setRequested(Boolean(data));
    } else {
      const { data, error } = await supabase
        .from('descent_requests')
        .select('id,subject,location,details,status,quote_amount,quote_currency')
        .eq('requester_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        setStatus('Chargement impossible.');
        return;
      }

      setMissions(data || []);
    }

    setLoaded(true);
  }, [mode, supabase, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    if (lock.current || !loaded) return;

    lock.current = true;
    setBusy(true);
    setStatus('');

    try {
      if (mode === 'premium') {
        const { error } = await supabase
          .from('premium_requests')
          .insert({ requester_id: userId });

        if (error) throw error;
        setRequested(true);
      } else {
        const { error } = await supabase
          .from('descent_requests')
          .insert({
            subject: subject.trim(),
            location: location.trim(),
            details: details.trim()
          });

        if (error) throw error;

        setSubject('');
        setLocation('');
        setDetails('');
      }

      setStatus('Votre demande a été enregistrée.');
      await load();
    } catch (error) {
      setStatus(
        (error as { message?: string }).message ||
        'Enregistrement impossible.'
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[#e5bb64]">
        {mode === 'premium' ? 'KONGO PREMIUM' : 'KONGO DESCENTE'}
      </h1>

      {status && (
        <p role="status" className="rounded-xl bg-[#10243c] p-3 text-[#e5bb64]">
          {status}
        </p>
      )}

      {mode === 'premium' ? (
        <section className="space-y-4 rounded-2xl bg-[#10243c] p-5">
          <h2 className="text-xl font-bold">Suivi avancé des projets</h2>

          {[
            'Suivi des objectifs et échéances',
            'Gestion des partenaires',
            'Suivi du budget et des activités',
            'Rapports et statistiques',
            'Historique et contrôle des accès'
          ].map(item => (
            <p key={item} className="rounded-xl bg-[#071426] p-3">
              {item}
            </p>
          ))}

          <p className="text-sm text-slate-400">
            Offre en préparation. Aucun paiement effectué à ce stade.
          </p>

          <button
            disabled={busy || requested || !loaded}
            onClick={submit}
            className="rounded-xl bg-[#e5bb64] p-4 font-bold text-[#071426] disabled:opacity-50">
            {requested ? 'Demande enregistrée' : 'Demander une adhésion Premium'}
          </button>
        </section>
      ) : (
        <>
          <section className="space-y-4 rounded-2xl bg-[#10243c] p-5">
            <h2 className="font-bold text-[#e5bb64]">
              Nouvelle demande de vérification
            </h2>

            <form
              className="space-y-3"
              onSubmit={e => {
                e.preventDefault();
                void submit();
              }}
            >
              <input
                required minLength={3} maxLength={160}
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="Nom du projet ou objet de la mission"
                className="w-full rounded-xl bg-[#071426] p-4"
              />

              <input
                required minLength={3} maxLength={200}
                value={location}
                onChange={e => setLocation(e.target.value)}
                placeholder="Pays, province et ville"
                className="w-full rounded-xl bg-[#071426] p-4"
              />

              <textarea
                required minLength={10} maxLength={5000}
                value={details}
                onChange={e => setDetails(e.target.value)}
                placeholder="Décrivez les éléments à vérifier sur le terrain"
                rows={5}
                className="w-full rounded-xl bg-[#071426] p-4"
              />

              <button
                disabled={busy || !loaded}
                type="submit"
                className="rounded-xl bg-[#e5bb64] p-4 font-bold text-[#071426] disabled:opacity-50">
                Envoyer la demande
              </button>
            </form>

            <p className="text-sm text-slate-400">
              Un devis devra être accepté avant tout engagement financier.
            </p>
          </section>

          <section className="space-y-3 rounded-2xl bg-[#10243c] p-5">
            <h2 className="font-bold text-[#e5bb64]">Mes missions</h2>

            {!missions.length && (
              <p className="text-slate-400">Aucune demande enregistrée.</p>
            )}

            {missions.map(m => (
              <article key={m.id} className="rounded-xl bg-[#071426] p-4">
                <h3 className="font-bold">{m.subject}</h3>
                <p className="text-slate-400">{m.location}</p>
                <p className="mt-2 text-[#e5bb64]">
                  {labels[m.status] || m.status}
                </p>

                {m.quote_amount !== null && (
                  <p>Devis : {m.quote_amount} {m.quote_currency}</p>
                )}
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

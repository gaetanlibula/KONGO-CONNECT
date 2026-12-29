'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';

type Mission = {
  id: string;
  request_id: string;
  requester_id: string;
  expert_id: string;
  status: string;
  mode: string;
};

type Request = {
  id: string;
  requester_id: string;
  subject: string;
  location: string;
  details: string;
  status: string;
};

type Expert = {
  user_id: string;
  expertise: string;
  active: boolean;
};

type Member = {
  id: string;
  full_name: string | null;
};

type Report = {
  mission_id: string;
  report_text: string;
};

type Evidence = {
  id: string;
  mission_id: string;
  file_name: string;
  url?: string;
};

const statuses: Record<string, string> = {
  assigned: 'En attente de l’expert',
  accepted: 'Mission acceptée',
  declined: 'Mission refusée',
  report_ready: 'Rapport à valider',
  closed: 'Mission clôturée',
  cancelled: 'Annulée'
};

export default function DescentMissions({
  userId, admin, missions, requests, experts, members, reports, evidence
}: {
  userId: string;
  admin: boolean;
  missions: Mission[];
  requests: Request[];
  experts: Expert[];
  members: Member[];
  reports: Report[];
  evidence: Evidence[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const field = 'w-full rounded-lg bg-[#071426] p-3 text-white';
  const button = 'rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-50';

  async function action(name: string, args: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setMessage('');

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc(name, args);

      if (error || data !== true) throw new Error();

      setMessage('Opération enregistrée.');
      router.refresh();

    } catch {
      setMessage('Opération refusée. Vérifiez les conditions de la mission.');
    } finally {
      setBusy(false);
    }
  }

  async function addExpert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    setBusy(true);

    try {
      const supabase = createClient();

      const { error } = await supabase
        .from('descent_experts')
        .insert({
          user_id: String(form.get('member')),
          expertise: String(form.get('expertise')).trim()
        });

      if (error) throw new Error();

      setMessage('Expert habilité.');
      router.refresh();

    } catch {
      setMessage('Habilitation impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function upload(
    event: FormEvent<HTMLFormElement>,
    mission: Mission
  ) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    const file = form.get('file');

    if (!(file instanceof File) || !file.size ||
        form.get('consent') !== 'on') return;

    const extensions: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'video/mp4': 'mp4',
      'application/pdf': 'pdf'
    };

    if (!extensions[file.type] || file.size > 30 * 1024 * 1024) {
      setMessage('Fichier non autorisé ou supérieur à 30 Mo.');
      return;
    }

    const supabase = createClient();

    const path = `${mission.id}/${userId}/${crypto.randomUUID()}.${extensions[file.type]}`;

    setBusy(true);

    try {
      const { error: uploadError } = await supabase.storage
        .from('kc-descent-evidence')
        .upload(path, file, { contentType: file.type });

      if (uploadError) throw new Error();

      const { error } = await supabase
        .from('descent_mission_files')
        .insert({
          mission_id: mission.id,
          object_path: path,
          file_name: file.name.slice(0, 200),
          mime_type: file.type,
          consent_confirmed: true
        });

      if (error) throw new Error();

      setMessage('Preuve autorisée enregistrée.');
      router.refresh();

    } catch {
      await supabase.storage.from('kc-descent-evidence').remove([path]);
      setMessage('Dépôt impossible.');

    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {message && <p role="status">{message}</p>}

      {admin && (
        <section className="space-y-5 rounded-2xl bg-[#10243c] p-5">

          <h2 className="text-xl font-bold text-[#e5bb64]">
            Habilitation des experts
          </h2>

          <form onSubmit={addExpert} className="space-y-3">
            <select name="member" required className={field}>
              <option value="">Choisir un membre</option>
              {members.filter(m => !experts.some(e => e.user_id === m.id))
                .map(member => (
                  <option key={member.id} value={member.id}>
                    {member.full_name || member.id}
                  </option>
                ))}
            </select>

            <input name="expertise" required minLength={3}
              maxLength={200} placeholder="Spécialité professionnelle"
              className={field} />

            <label className="flex gap-2">
              <input type="checkbox" required />
              Accord de l’expert obtenu.
            </label>

            <button disabled={busy} className={button}>
              Habiliter l’expert
            </button>
          </form>

          <h2 className="text-xl font-bold text-[#e5bb64]">
            Affecter une mission
          </h2>

          <form className="space-y-3" onSubmit={event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);

            action('kc_assign_descent_mission', {
              p_request: String(form.get('request')),
              p_expert: String(form.get('expert')),
              p_mode: 'test'
            });
          }}>
            <select name="request" required className={field}>
              <option value="">Choisir une demande</option>
              {requests.filter(r => r.status === 'quote_accepted' &&
                !missions.some(m => m.request_id === r.id && m.status !== 'declined'))
                .map(r => (
                  <option key={r.id} value={r.id}>{r.subject}</option>
                ))}
            </select>

            <select name="expert" required className={field}>
              <option value="">Choisir un expert</option>
              {experts.filter(e => e.active).map(e => (
                <option key={e.user_id} value={e.user_id}>
                  {members.find(m => m.id === e.user_id)?.full_name ||
                    e.user_id} — {e.expertise}
                </option>
              ))}
            </select>

            <p className="text-sm text-slate-300">
              Mode Test : paiement simulé vérifié requis.
            </p>

            <button disabled={busy} className={button}>
              Affecter la mission de test
            </button>
          </form>
        </section>
      )}

      <h2 className="text-xl font-bold text-[#e5bb64]">
        Missions KONGO DESCENTE
      </h2>

      {!missions.length && <p>Aucune mission affectée.</p>}

      {missions.map(mission => {
        const request = requests.find(r => r.id === mission.request_id);
        const report = reports.find(r => r.mission_id === mission.id);
        const isExpert = mission.expert_id === userId;

        return (
          <article key={mission.id}
            className="space-y-4 rounded-2xl bg-[#10243c] p-5">

            <h3 className="text-lg font-bold">
              {request?.subject || 'Mission professionnelle'}
            </h3>

            <p>{request?.location}</p>
            <p>{request?.details}</p>

            <p className="text-[#e5bb64]">
              {statuses[mission.status] || mission.status}
            </p>

            {mission.mode === 'test' && (
              <p className="text-sm text-slate-400">
                Simulation — aucune intervention physique autorisée.
              </p>
            )}

            {isExpert && mission.status === 'assigned' && (
              <div className="flex flex-wrap gap-2">
                <button disabled={busy} className={button}
                  onClick={() => action('kc_respond_descent_mission', {
                    p_mission: mission.id,
                    p_decision: 'accepted'
                  })}>Accepter</button>

                <button disabled={busy} className={button}
                  onClick={() => action('kc_respond_descent_mission', {
                    p_mission: mission.id,
                    p_decision: 'declined'
                  })}>Refuser</button>
              </div>
            )}

            {isExpert && mission.status === 'accepted' && (
              <>
                <form onSubmit={event => upload(event, mission)}
                  className="space-y-3">
                  <input name="file" type="file" required
                    accept="image/jpeg,image/png,image/webp,video/mp4,application/pdf"
                    className={field} />

                  <label className="flex gap-2">
                    <input name="consent" type="checkbox" required />
                    Collecte et diffusion de cette preuve autorisées.
                  </label>

                  <button disabled={busy} className={button}>
                    Déposer une preuve
                  </button>
                </form>

                <form className="space-y-3" onSubmit={event => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);

                  action('kc_submit_descent_report', {
                    p_mission: mission.id,
                    p_report: String(form.get('report'))
                  });
                }}>
                  <textarea name="report" required minLength={10}
                    maxLength={10000} rows={6}
                    placeholder="Rapport détaillé de mission"
                    className={field} />

                  <button disabled={busy} className={button}>
                    Soumettre le rapport
                  </button>
                </form>
              </>
            )}

            {report && (
              <div className="rounded-xl bg-[#071426] p-4">
                <h4 className="font-bold text-[#e5bb64]">Rapport</h4>
                <p className="mt-2 whitespace-pre-wrap">
                  {report.report_text}
                </p>
              </div>
            )}

            {evidence.filter(e => e.mission_id === mission.id)
              .map(e => (
                <div key={e.id}>
                  {e.url ? (
                    <a href={e.url} target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#e5bb64] underline">
                      {e.file_name}
                    </a>
                  ) : e.file_name}
                </div>
              ))}

            {admin && mission.status === 'report_ready' && (
              <button disabled={busy} className={button}
                onClick={() => action('kc_close_descent_mission', {
                  p_mission: mission.id
                })}>
                Valider et transmettre le rapport
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}

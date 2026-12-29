'use client';

import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase';

type Profile = {
  id: string;
  full_name: string;
  directory_visible: boolean;
};

type Project = {
  id: string;
  owner_id: string;
  title: string;
  status: string;
  visibility: string;
  hidden: boolean;
};

type Verification = {
  user_id: string;
  status: string;
};

type Certification = {
  project_id: string;
  status: string;
};

const labels: Record<string,string> = {
  unverified: 'Non certifié',
  pending: 'En cours de vérification',
  verified: 'Certifié',
  rejected: 'Refusé'
};

const button =
  'rounded-xl bg-[#e5bb64] px-4 py-3 font-bold text-[#071426] disabled:opacity-40';

const panel =
  'space-y-4 rounded-2xl bg-[#10243c] p-5';

export default function CertificationCenter({
  userId,
  admin
}: {
  userId: string;
  admin: boolean;
}) {
  const [profiles,setProfiles] = useState<Profile[]>([]);
  const [projects,setProjects] = useState<Project[]>([]);
  const [verifications,setVerifications] =
    useState<Verification[]>([]);
  const [certifications,setCertifications] =
    useState<Certification[]>([]);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [note,setNote] = useState('');

  const load = useCallback(async () => {
    const supabase = createClient();

    const [p,j,v,c] = await Promise.all([
      supabase.from('profiles')
        .select('id,full_name,directory_visible')
        .limit(200),
      supabase.from('projects')
        .select('id,owner_id,title,status,visibility,hidden')
        .limit(200),
      supabase.from('profile_verifications')
        .select('user_id,status')
        .limit(200),
      supabase.from('project_certifications')
        .select('project_id,status')
        .limit(200)
    ]);

    if (p.error || j.error || v.error || c.error) {
      setMessage('Chargement incomplet des certifications.');
    }

    setProfiles(p.data || []);
    setProjects(j.data || []);
    setVerifications(v.data || []);
    setCertifications(c.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const myStatus =
    verifications.find(v => v.user_id === userId)?.status
    || 'unverified';

  function projectStatus(id: string) {
    return certifications.find(c => c.project_id === id)?.status
      || 'unverified';
  }

  async function request(kind: string,id: string) {
    if (busy) return;

    setBusy(true);
    setMessage('');

    try {
      const {error} = await createClient()
        .rpc('kc_request_certification',{
          p_kind: kind,
          p_target: id
        });

      if (error) throw error;

      setMessage('Demande enregistrée.');
      await load();
    } catch {
      setMessage('Demande impossible. Vérifiez les conditions.');
    } finally {
      setBusy(false);
    }
  }

  async function review(
    kind: string,
    id: string,
    decision: string
  ) {
    if (!admin || busy) return;

    if (note.trim().length < 10) {
      setMessage('Indiquez un motif de contrôle détaillé.');
      return;
    }

    setBusy(true);

    try {
      const {error} = await createClient()
        .rpc('kc_review_certification',{
          p_kind: kind,
          p_target: id,
          p_decision: decision,
          p_note: note.trim()
        });

      if (error) throw error;

      setNote('');
      setMessage('Décision administrative enregistrée.');
      await load();
    } catch {
      setMessage('Décision refusée ou non autorisée.');
    } finally {
      setBusy(false);
    }
  }

  function badge(status: string) {
    return (
      <span className={
        status === 'verified'
          ? 'inline-flex items-center gap-2 text-green-400'
          : 'text-slate-300'
      }>
        {status === 'verified' && <BadgeCheck size={20}/>}
        {labels[status] || status}
      </span>
    );
  }

  if (loading) return <p>Chargement...</p>;

  return (
    <div className="space-y-5">

      {message && (
        <p role="status" className={panel}>{message}</p>
      )}

      <section className={panel}>
        <h2 className="flex items-center gap-2 font-bold text-[#e5bb64]">
          <ShieldCheck/> Certification professionnelle
        </h2>

        <div>{badge(myStatus)}</div>

        <p className="text-sm text-slate-400">
          Votre identité professionnelle est examinée
          par un administrateur habilité.
        </p>

        {!['pending','verified'].includes(myStatus) && (
          <button className={button} disabled={busy}
            onClick={() => request('profile',userId)}>
            Demander ma certification
          </button>
        )}
      </section>

      <section className={panel}>
        <h2 className="font-bold text-[#e5bb64]">
          Certification de mes projets
        </h2>

        {projects.filter(p => p.owner_id === userId).map(p => (
          <article key={p.id}
            className="space-y-3 rounded-xl bg-[#071426] p-4">
            <h3 className="font-bold">{p.title}</h3>
            <div>{badge(projectStatus(p.id))}</div>

            {!['pending','verified'].includes(projectStatus(p.id))
              && (
                <button className={button}
                  disabled={busy || myStatus !== 'verified'
                    || p.status !== 'published' || p.hidden}
                  onClick={() => request('project',p.id)}>
                  Demander la certification du projet
                </button>
              )}
          </article>
        ))}

        {myStatus !== 'verified' && (
          <p className="text-sm text-slate-400">
            Votre profil doit d'abord être certifié.
          </p>
        )}
      </section>

      <section className={panel}>
        <h2 className="font-bold text-[#e5bb64]">
          Projets certifiés
        </h2>

        {projects.filter(p =>
          projectStatus(p.id) === 'verified'
          && p.status === 'published'
          && p.visibility === 'public'
          && !p.hidden
        ).map(p => (
          <article key={p.id}
            className="flex items-center gap-3 rounded-xl bg-[#071426] p-4">
            <BadgeCheck className="text-green-400"/>
            <span>{p.title}</span>
          </article>
        ))}

        <p className="text-sm text-slate-400">
          La certification ne garantit pas le rendement
          d'un investissement.
        </p>
      </section>

      {admin && (
        <section className={panel}>
          <h2 className="font-bold text-[#e5bb64]">
            Administration des certifications
          </h2>

          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            maxLength={1000}
            placeholder="Motif et résultat du contrôle effectué"
            className="w-full rounded-xl bg-[#071426] p-4"
          />

          {verifications.filter(v =>
            ['pending','verified'].includes(v.status)
          ).map(v => (
            <article key={v.user_id}
              className="space-y-3 rounded-xl bg-[#071426] p-4">

              <h3 className="font-bold">
                {profiles.find(p=>p.id===v.user_id)?.full_name
                  || 'Membre'}
              </h3>

              <div>{badge(v.status)}</div>

              <div className="flex flex-wrap gap-2">
                {(v.status === 'pending'
                  ? ['verified','rejected']
                  : ['unverified']).map(decision => (
                  <button key={decision}
                    disabled={busy || v.user_id===userId}
                    className={button}
                    onClick={() =>
                      review('profile',v.user_id,decision)}>
                    {decision==='verified' ? 'Certifier'
                      : decision==='rejected' ? 'Refuser'
                      : 'Révoquer'}
                  </button>
                ))}
              </div>
            </article>
          ))}

          {certifications.filter(c =>
            ['pending','verified'].includes(c.status)
          ).map(c => {
            const project = projects.find(
              p => p.id === c.project_id
            );

            return (
              <article key={c.project_id}
                className="space-y-3 rounded-xl bg-[#071426] p-4">

                <h3 className="font-bold">
                  {project?.title || 'Projet'}
                </h3>

                <div>{badge(c.status)}</div>

                <div className="flex flex-wrap gap-2">
                  {(c.status === 'pending'
                    ? ['verified','rejected']
                    : ['unverified']).map(decision => (
                    <button key={decision}
                      disabled={busy || project?.owner_id===userId}
                      className={button}
                      onClick={() =>
                        review('project',c.project_id,decision)}>
                      {decision==='verified' ? 'Certifier'
                        : decision==='rejected' ? 'Refuser'
                        : 'Révoquer'}
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
        </section>
      )}

    </div>
  );
}

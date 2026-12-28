'use client';

import ProjectVault from '@/components/project-vault';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Plus, Briefcase, Lock, Globe, Archive, Pencil, Check, X } from 'lucide-react';
import { createClient } from '@/lib/supabase';

type Project = {
  id: string;
  title: string;
  description: string;
  sector: string;
  city: string;
  budget: number | null;
  funding_requested: number | null;
  currency: string;
  visibility: string;
  status: string;
  created_at: string;
};

export default function MyProjects({ userId }: {
  userId: string;
}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('projects')
      .select('id,title,description,sector,city,budget,funding_requested,currency,visibility,status,created_at')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      setMessage('Impossible de charger les projets.');
    } else {
      setProjects(data || []);
    }

    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function update(
    id: string,
    changes: Record<string, string>
  ) {
    if (busy) return;

    setBusy(true);
    setMessage('');

    try {
      const supabase = createClient();

      const { error } = await supabase
        .from('projects')
        .update(changes)
        .eq('id', id)
        .eq('owner_id', userId)
        .select('id')
        .single();

      if (error) throw error;

      setEditing(null);
      setMessage('Projet mis à jour.');
      await load();

    } catch {
      setMessage('Modification impossible.');
    } finally {
      setBusy(false);
    }
  }

  function money(
    amount: number | null,
    currency: string
  ) {
    return amount === null
      ? 'Non renseigné'
      : Number(amount).toLocaleString('fr-FR') + ' ' + currency;
  }

  return (
    <div className="space-y-5">

      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#e5bb64]">
          Mes projets
        </h1>

        <Link href="/publier"
          className="flex items-center gap-2 rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]">
          <Plus size={20} />
          Nouveau
        </Link>
      </div>

      {message && (
        <p role="status" className="rounded-xl bg-[#10243c] p-3 text-[#e5bb64]">
          {message}
        </p>
      )}

      {loading && <p>Chargement...</p>}

      {!loading && !projects.length && (
        <p className="rounded-xl bg-[#10243c] p-5 text-center">
          Aucun projet enregistré.
        </p>
      )}

      {projects.map(project => (
        <article key={project.id}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#10243c] p-5">

          <div className="flex items-center gap-3">
            <Briefcase className="text-[#e5bb64]" />

            <div className="min-w-0 flex-1">
              <h2 className="break-words text-xl font-bold text-[#e5bb64]">
                {project.title}
              </h2>

              <p className="text-sm text-slate-400">
                {project.sector} · {project.city}
              </p>
            </div>
          </div>

          <p className="text-sm text-[#e5bb64]">
            {project.status === 'archived'
              ? 'Archivé'
              : project.status === 'published'
                && project.visibility === 'public'
                ? 'Publié'
                : 'Confidentiel'}
          </p>

          {editing === project.id ? (
            <div className="space-y-3">

              <input value={title}
                onChange={e => setTitle(e.target.value)}
                maxLength={160}
                className="w-full rounded-xl bg-[#071426] p-3" />

              <textarea value={description}
                onChange={e => setDescription(e.target.value)}
                maxLength={12000} rows={4}
                className="w-full rounded-xl bg-[#071426] p-3" />

              <div className="flex gap-3">
                <button type="button"
                  disabled={busy || title.trim().length < 3}
                  onClick={() => update(project.id, {
                    title: title.trim(),
                    description: description.trim()
                  })}
                  className="flex gap-2 text-emerald-400">
                  <Check size={18} /> Enregistrer
                </button>

                <button type="button"
                  disabled={busy}
                  onClick={() => setEditing(null)}
                  className="flex gap-2">
                  <X size={18} /> Annuler
                </button>
              </div>
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words text-slate-300">
              {project.description}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#071426] p-3">
            <div>
              <p className="text-xs text-slate-400">Budget</p>
              <p className="font-bold">
                {money(project.budget, project.currency)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">
                Financement recherché
              </p>
              <p className="font-bold">
                {money(project.funding_requested, project.currency)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 border-t border-white/10 pt-3 text-sm text-[#e5bb64]">

            <button type="button" disabled={busy}
              onClick={() => {
                setEditing(project.id);
                setTitle(project.title);
                setDescription(project.description);
              }}
              className="flex items-center gap-2">
              <Pencil size={18} /> Modifier
            </button>

            <button type="button" disabled={busy}
              onClick={() => {
                if (window.confirm(
                  'Rendre ce projet visible aux membres ?'
                )) {
                  void update(project.id, {
                    visibility: 'public',
                    status: 'published'
                  });
                }
              }}
              className="flex items-center gap-2">
              <Globe size={18} /> Publier
            </button>

            <button type="button" disabled={busy}
              onClick={() => update(project.id, {
                visibility: 'private',
                status: 'draft'
              })}
              className="flex items-center gap-2">
              <Lock size={18} /> Confidentiel
            </button>

            <button type="button" disabled={busy}
              onClick={() => update(project.id, {
                status: 'archived',
                visibility: 'private'
              })}
              className="flex items-center gap-2">
              <Archive size={18} /> Archiver
            </button>

          </div>

          <ProjectVault projectId={project.id} />

        </article>
      ))}
    </div>
  );
}

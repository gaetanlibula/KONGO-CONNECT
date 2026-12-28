'use client';

import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Upload, FileText, Download, Lock } from 'lucide-react';
import { createClient } from '@/lib/supabase';

type Deposit = {
  id: string;
  filename: string;
  object_path: string;
  sha256: string;
  created_at: string;
  file_size: number;
};

export default function ProjectVault({
  projectId
}: {
  projectId: string;
}) {
  const [opened, setOpened] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('project_deposits')
      .select('id,filename,object_path,sha256,created_at,file_size')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });

    if (error) {
      setMessage('Historique indisponible.');
      return;
    }

    setDeposits(data || []);
  }, [projectId]);

  useEffect(() => {
    if (opened) void load();
  }, [opened, load]);

  async function upload() {
    if (!file || busy) return;

    if (file.size > 20 * 1024 * 1024) {
      setMessage('Maximum 20 Mo par document.');
      return;
    }

    setBusy(true);
    setMessage('');

    try {
      const form = new FormData();

      form.append('projectId', projectId);
      form.append('file', file);

      const response = await fetch('/api/projets/depot', {
        method: 'POST',
        body: form
      });

      const raw = await response.text();

      if (!raw.trim()) {
        throw new Error(
          'Réponse serveur vide — HTTP ' + response.status
        );
      }

      let result;

      try {
        result = JSON.parse(raw);
      } catch {
        throw new Error(
          'Réponse serveur invalide — HTTP ' + response.status
        );
      }

      if (!response.ok) {
        throw new Error(result.error || 'Dépôt impossible.');
      }

      setFile(null);
      setMessage('Document déposé et horodaté avec succès.');
      await load();

    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Dépôt impossible.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function download(deposit: Deposit) {
    const supabase = createClient();

    const { data, error } = await supabase.storage
      .from('kc-project-vault')
      .createSignedUrl(
        deposit.object_path,
        60,
        { download: deposit.filename }
      );

    if (error || !data?.signedUrl) {
      setMessage('Téléchargement impossible.');
      return;
    }

    const link = document.createElement('a');
    link.href = data.signedUrl;
    link.rel = 'noopener noreferrer';
    link.click();
  }

  return (
    <section className="space-y-4 rounded-xl border border-[#e5bb64]/30 bg-[#071426] p-4">

      <button
        type="button"
        disabled={busy}
        aria-expanded={opened}
        onClick={() => setOpened(old => !old)}
        className="flex w-full items-center gap-3 text-left font-bold text-[#e5bb64]"
      >
        <ShieldCheck size={25} />
        KONGO CONNECT PROTECT
      </button>

      {opened && (
        <div className="space-y-4">

          <p className="flex items-center gap-2 text-sm text-slate-300">
            <Lock size={17} />
            Coffre-fort documentaire privé
          </p>

          <label className="block cursor-pointer rounded-xl border border-dashed border-[#e5bb64]/40 p-5 text-center">

            <Upload className="mx-auto mb-2 text-[#e5bb64]" />

            <span>
              {file ? file.name : 'Sélectionner un document'}
            </span>

            <input
              type="file"
              disabled={busy}
              accept="application/pdf,image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={e => {
                setFile(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />

            <p className="mt-2 text-xs text-slate-400">
              PDF ou image · Maximum 20 Mo
            </p>

          </label>

          <button
            type="button"
            disabled={!file || busy}
            onClick={upload}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-40"
          >
            <ShieldCheck size={20} />
            {busy ? 'Dépôt en cours...' : 'Sécuriser le document'}
          </button>

          {message && (
            <p role="status" className="text-sm text-[#e5bb64]">
              {message}
            </p>
          )}

          <h3 className="font-semibold">
            Historique des dépôts ({deposits.length})
          </h3>

          {deposits.map(deposit => (
            <article key={deposit.id}
              className="space-y-3 rounded-xl bg-[#10243c] p-4">

              <div className="flex items-center gap-3">
                <FileText className="shrink-0 text-[#e5bb64]" />
                <p className="min-w-0 break-all font-semibold">
                  {deposit.filename}
                </p>
              </div>

              <p className="text-xs text-slate-400">
                Déposé le {
                  new Date(deposit.created_at)
                    .toLocaleString('fr-FR')
                }
              </p>

              <p className="text-xs text-slate-400">
                {(deposit.file_size / 1048576).toFixed(2)} Mo
              </p>

              <div>
                <p className="text-xs text-[#e5bb64]">
                  Référence du dépôt
                </p>
                <p className="break-all text-xs">
                  {deposit.id}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#e5bb64]">
                  Empreinte SHA-256
                </p>
                <p className="break-all font-mono text-xs">
                  {deposit.sha256}
                </p>
              </div>

              <button type="button"
                onClick={() => download(deposit)}
                className="flex items-center gap-2 text-sm text-[#e5bb64]">
                <Download size={18} />
                Télécharger le document
              </button>

            </article>
          ))}

          {!deposits.length && (
            <p className="text-sm text-slate-400">
              Aucun document déposé.
            </p>
          )}

        </div>
      )}

    </section>
  );
}

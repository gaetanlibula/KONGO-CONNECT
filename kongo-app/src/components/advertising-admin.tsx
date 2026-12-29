'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';

type Campaign = {
  id: string;
  advertiser: string;
  title: string;
  status: string;
  starts_at: string;
  ends_at: string;
};

export default function AdvertisingAdmin({
  userId,
  campaigns
}: {
  userId: string;
  campaigns: Campaign[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const supabase = createClient();

    let mediaPath: string | null = null;
    let mediaKind: string | null = null;

    setBusy(true);
    setMessage('');

    try {
      const file = form.get('media');

      const starts = new Date(String(form.get('start')));
      const ends = new Date(String(form.get('end')));

      if (!Number.isFinite(starts.getTime()) ||
          !Number.isFinite(ends.getTime()) ||
          ends <= starts) {
        throw new Error('Dates de diffusion invalides.');
      }

      const target = String(form.get('url') || '').trim();

      if (target && new URL(target).protocol !== 'https:') {
        throw new Error('Un lien HTTPS est requis.');
      }

      if (file instanceof File && file.size > 0) {
        const extensions: Record<string, string> = {
          'image/jpeg': 'jpg',
          'image/png': 'png',
          'image/webp': 'webp',
          'video/mp4': 'mp4',
          'video/webm': 'webm'
        };

        const extension = extensions[file.type];

        if (!extension || file.size > 30 * 1024 * 1024) {
          throw new Error('Format non autorisé ou fichier supérieur à 30 Mo.');
        }

        mediaKind = file.type.startsWith('image/') ? 'image' : 'video';
        mediaPath = `${userId}/${crypto.randomUUID()}.${extension}`;

        const { error } = await supabase.storage
          .from('kc-advertising')
          .upload(mediaPath, file, { contentType: file.type });

        if (error) {
          mediaPath = null;
          throw new Error('Envoi du média impossible.');
        }
      }

      const { error } = await supabase
        .from('advertising_campaigns')
        .insert({
          advertiser: String(form.get('advertiser')).trim(),
          title: String(form.get('title')).trim(),
          body: String(form.get('body')).trim(),
          target_url: target || null,
          media_kind: mediaKind,
          media_path: mediaPath,
          starts_at: starts.toISOString(),
          ends_at: ends.toISOString(),
          status: 'draft'
        });

      if (error) throw new Error('Création de la campagne impossible.');

      setMessage('Campagne créée. Elle attend sa publication.');
      formElement.reset();
      router.refresh();

    } catch (error) {
      if (mediaPath) {
        await supabase.storage.from('kc-advertising').remove([mediaPath]);
      }

      setMessage(
        error instanceof Error ? error.message : 'Opération impossible.'
      );

    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(id: string, status: string) {
    setBusy(true);
    setMessage('');

    try {
      const supabase = createClient();

      const { data, error } = await supabase
        .from('advertising_campaigns')
        .update({ status })
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error || !data) throw new Error();

      setMessage('Statut de la campagne mis à jour.');
      router.refresh();

    } catch {
      setMessage('Modification impossible.');

    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full rounded-lg bg-[#071426] p-3 text-white';

  return (
    <div className="space-y-5">

      {message && <p role="status">{message}</p>}

      <form
        onSubmit={create}
        className="space-y-4 rounded-2xl bg-[#10243c] p-5"
      >
        <h2 className="text-xl font-bold text-[#e5bb64]">
          Nouvelle campagne publicitaire
        </h2>

        <input name="advertiser" required maxLength={100}
          placeholder="Nom de l'entreprise" className={field} />

        <input name="title" required maxLength={120}
          placeholder="Titre de la publicité" className={field} />

        <textarea name="body" required maxLength={1000}
          placeholder="Description de l'offre" className={field} />

        <input name="url" type="url"
          placeholder="Lien commercial HTTPS" className={field} />

        <label className="block">
          Image ou vidéo publicitaire — 30 Mo maximum
          <input type="file" name="media"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            className={field} />
        </label>

        <label className="block">
          Début de diffusion
          <input type="datetime-local" name="start" required className={field} />
        </label>

        <label className="block">
          Fin de diffusion
          <input type="datetime-local" name="end" required className={field} />
        </label>

        <button disabled={busy}
          className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]">
          Enregistrer la campagne
        </button>
      </form>

      <h2 className="text-xl font-bold text-[#e5bb64]">
        Campagnes publicitaires
      </h2>

      {!campaigns.length && <p>Aucune campagne.</p>}

      {campaigns.map(campaign => (
        <article key={campaign.id}
          className="space-y-3 rounded-2xl bg-[#10243c] p-5">

          <h3 className="font-bold">{campaign.title}</h3>

          <p>{campaign.advertiser}</p>

          <p className="text-sm text-slate-400">
            {campaign.status === 'published' ? 'Publiée' :
             campaign.status === 'paused' ? 'Suspendue' : 'Brouillon'}
          </p>

          <button
            disabled={busy}
            onClick={() => changeStatus(
              campaign.id,
              campaign.status === 'published' ? 'paused' : 'published'
            )}
            className="rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426]"
          >
            {campaign.status === 'published' ? 'Suspendre' : 'Publier'}
          </button>
        </article>
      ))}
    </div>
  );
}

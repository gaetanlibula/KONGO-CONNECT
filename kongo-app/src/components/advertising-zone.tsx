'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';

type Ad = {
  id: string;
  advertiser: string;
  title: string;
  body: string;
  target_url: string | null;
  media_kind: string | null;
  media_path: string | null;
  mediaUrl?: string;
};

export default function AdvertisingZone() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        const supabase = createClient();
        const now = new Date().toISOString();

        const { data, error } = await supabase
          .from('advertising_campaigns')
          .select('id,advertiser,title,body,target_url,media_kind,media_path')
          .eq('status', 'published')
          .lte('starts_at', now)
          .gt('ends_at', now)
          .order('starts_at', { ascending: false })
          .limit(5);

        if (error) throw error;

        const items = await Promise.all(
          (data || []).map(async ad => {
            if (!ad.media_path) return ad;

            const { data: media } = await supabase.storage
              .from('kc-advertising')
              .createSignedUrl(ad.media_path, 900);

            return { ...ad, mediaUrl: media?.signedUrl };
          })
        );

        if (mounted) setAds(items);
      } catch {
        if (mounted) setAds([]);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();

    return () => { mounted = false; };
  }, []);

  if (loading) return null;

  const ad = ads[index];

  return (
    <section
      aria-label="Espace publicitaire"
      className="my-4 rounded-2xl border border-[#e5bb64]/30 bg-[#10243c] p-4 text-white"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wide text-[#e5bb64]">
          PUBLICITÉ · SPONSORISÉ
        </span>

        {ads.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex((index + 1) % ads.length)}
            className="text-sm text-[#e5bb64]"
          >
            Suivante →
          </button>
        )}
      </div>

      {!ad ? (
        <div className="rounded-xl bg-[#071426] p-5">
          <h3 className="font-bold text-[#e5bb64]">
            Votre entreprise sur KONGO CONNECT
          </h3>
          <p className="mt-2 text-sm text-slate-300">
            Espace réservé à la promotion professionnelle.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {ad.mediaUrl && ad.media_kind === 'image' && (
            <img
              src={ad.mediaUrl}
              alt={ad.title}
              loading="lazy"
              className="max-h-64 w-full rounded-xl object-cover"
            />
          )}

          {ad.mediaUrl && ad.media_kind === 'video' && (
            <video
              src={ad.mediaUrl}
              controls
              playsInline
              preload="none"
              className="max-h-64 w-full rounded-xl"
            />
          )}

          <p className="text-sm text-slate-400">{ad.advertiser}</p>

          <h3 className="text-lg font-bold">{ad.title}</h3>

          <p>{ad.body}</p>

          {ad.target_url?.startsWith('https://') && (
            <a
              href={ad.target_url}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="inline-block rounded-xl bg-[#e5bb64] px-4 py-3 font-bold text-[#071426]"
            >
              Découvrir l'offre
            </a>
          )}
        </div>
      )}
    </section>
  );
}

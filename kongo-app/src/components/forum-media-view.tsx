'use client';

import { useEffect, useState } from 'react';
import { FileText, ExternalLink } from 'lucide-react';
import { createClient } from '@/lib/supabase';

import {
  getForumMediaUrl,
  type ForumMedia
} from '@/lib/forum-media';

type MediaItem = ForumMedia & {
  url: string;
};

export default function ForumMediaView({
  postId
}: {
  postId: string;
}) {

  const [items, setItems] = useState<MediaItem[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const supabase = createClient();

        const { data, error } = await supabase
          .from('community_post_media')
          .select('*')
          .eq('post_id', postId)
          .order('position');

        if (error) throw error;

        const result = await Promise.all(
          (data || []).map(async media => ({
            ...media,
            url: await getForumMediaUrl(media)
          }))
        );

        if (active) {
          setItems(result);
          setError('');
        }

      } catch {
        if (active) {
          setError('Pièces jointes indisponibles.');
        }
      }
    }

    void load();

    const timer = window.setInterval(
      () => void load(), 240000
    );

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [postId]);

  if (error) {
    return (
      <p className="mt-3 text-sm text-red-400">
        {error}
      </p>
    );
  }

  if (!items.length) return null;

  return (
    <div className="mt-4 space-y-3">

      {items.map(item => (
        <div key={item.id}
          className="overflow-hidden rounded-xl
            border border-white/10 bg-[#071426]">

          {item.bucket_id === 'kc-forum-images' && (
            <a href={item.url}
              target="_blank"
              rel="noopener noreferrer">
              <img
                src={item.url}
                alt={item.filename}
                loading="lazy"
                className="max-h-[500px] w-full object-contain"
              />
            </a>
          )}

          {item.bucket_id === 'kc-forum-videos' && (
            <video
              src={item.url}
              controls
              playsInline
              preload="metadata"
              className="max-h-[500px] w-full"
            />
          )}

          {item.bucket_id === 'kc-forum-audio' && (
            <div className="p-3">
              <p className="mb-3 text-sm text-[#e5bb64]">
                Message vocal
              </p>
              <audio
                src={item.url}
                controls
                preload="metadata"
                className="w-full"
              />
            </div>
          )}

          {item.bucket_id === 'kc-forum-documents' && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-4
                text-[#e5bb64]"
            >
              <FileText size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {item.filename}
                </p>
                <p className="text-xs text-slate-400">
                  Ouvrir le document PDF
                </p>
              </div>
              <ExternalLink size={20} />
            </a>
          )}

        </div>
      ))}

    </div>
  );
}

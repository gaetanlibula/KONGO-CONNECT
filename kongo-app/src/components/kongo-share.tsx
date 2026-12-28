'use client';

import { useState } from 'react';
import { Share2, Copy, ExternalLink } from 'lucide-react';

const networks = [
  ['WhatsApp', 'https://web.whatsapp.com/'],
  ['Facebook', 'https://www.facebook.com/'],
  ['LinkedIn', 'https://www.linkedin.com/'],
  ['Instagram', 'https://www.instagram.com/'],
  ['TikTok', 'https://www.tiktok.com/'],
  ['YouTube', 'https://www.youtube.com/'],
  ['X', 'https://x.com/'],
  ['Telegram', 'https://web.telegram.org/']
];

export default function KongoShare() {
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('');
  const [status, setStatus] = useState('');

  function getContent() {
    if (url.trim()) {
      const link = new URL(url.trim());
      if (link.protocol !== 'https:') {
        throw new Error('Utilisez un lien public HTTPS.');
      }
    }

    return [message.trim(), url.trim()]
      .filter(Boolean).join('\n\n');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(getContent());
      setStatus('Contenu copié. Vous pouvez le coller dans votre réseau social.');
    } catch {
      setStatus('Copie impossible ou lien invalide.');
    }
  }

  async function share() {
    try {
      const text = getContent();

      if (navigator.share) {
        await navigator.share({ text });
        setStatus('Partage effectué.');
      } else {
        await copy();
      }
    } catch {
      setStatus('Partage annulé ou indisponible.');
    }
  }

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl bg-[#10243c] p-5">
        <h2 className="font-bold text-[#e5bb64]">
          Préparer un partage
        </h2>

        <textarea
          value={message}
          onChange={e => setMessage(e.target.value)}
          rows={4}
          placeholder="Décrivez votre projet ou publication..."
          className="w-full rounded-xl bg-[#071426] p-4"
        />

        <input
          value={url}
          onChange={e => setUrl(e.target.value)}
          type="url"
          placeholder="Lien public HTTPS (facultatif)"
          className="w-full rounded-xl bg-[#071426] p-4"
        />

        <div className="flex flex-wrap gap-3">
          <button
            disabled={!message.trim() && !url.trim()}
            onClick={share}
            className="flex items-center gap-2 rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-40">
            <Share2 size={20}/> Partager
          </button>

          <button
            disabled={!message.trim() && !url.trim()}
            onClick={copy}
            className="flex items-center gap-2 rounded-xl bg-[#071426] p-3 text-[#e5bb64] disabled:opacity-40">
            <Copy size={20}/> Copier
          </button>
        </div>

        <p role="status" className="text-sm text-[#e5bb64]">
          {status}
        </p>
      </section>

      <section className="rounded-2xl bg-[#10243c] p-5">
        <h2 className="mb-4 font-bold text-[#e5bb64]">
          Réseaux sociaux
        </h2>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {networks.map(([name, href]) => (
            <a key={name}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl bg-[#071426] p-4">
              {name}
              <ExternalLink size={16} className="text-[#e5bb64]"/>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

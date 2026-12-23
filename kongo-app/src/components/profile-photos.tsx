'use client';

import { useEffect, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';

export default function ProfilePhoto({
  label,
  initialUrl,
  cover = false,
  onChange,
}: {
  label: string;
  initialUrl?: string;
  cover?: boolean;
  onChange: (file: File | null) => void;
}) {
  const [source, setSource] = useState('');
  const [removed, setRemoved] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [message, setMessage] = useState('');

  useEffect(() => {
    return () => {
      if (source) URL.revokeObjectURL(source);
    };
  }, [source]);

  function selectFile(file?: File) {
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMessage('Format accepté : JPG, PNG ou WebP.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessage('La photo ne doit pas dépasser 10 Mo.');
      return;
    }

    setMessage('Ajustez le cadrage puis validez.');
    setRemoved(false);
    setZoom(1);
    setX(50);
    setY(50);
    setSource(URL.createObjectURL(file));
  }

  async function validatePhoto() {
    try {
      const image = new Image();
      image.src = source;
      await image.decode();

      const canvas = document.createElement('canvas');
      canvas.width = cover ? 1600 : 800;
      canvas.height = cover ? 600 : 800;

      const context = canvas.getContext('2d');
      if (!context) throw new Error();

      const scale = Math.max(
        canvas.width / image.width,
        canvas.height / image.height
      ) * zoom;

      const width = image.width * scale;
      const height = image.height * scale;

      context.fillStyle = '#071426';
      context.fillRect(0, 0, canvas.width, canvas.height);

      context.drawImage(
        image,
        (canvas.width - width) * x / 100,
        (canvas.height - height) * y / 100,
        width,
        height
      );

      const blob = await new Promise<Blob | null>(resolve =>
        canvas.toBlob(resolve, 'image/webp', 0.88)
      );

      if (!blob) throw new Error();

      onChange(new File([blob], 'photo.webp', {
        type: 'image/webp'
      }));

      setMessage('✓ Photo prête à être enregistrée.');
    } catch {
      setMessage('Impossible de traiter cette photo.');
    }
  }

  const preview = removed ? '' : source || initialUrl;

  return (
    <section className="rounded-2xl border border-white/10 p-4">
      <h2 className="mb-4 font-semibold text-[#e5bb64]">
        {label}
      </h2>

      <div
        className={`relative mx-auto overflow-hidden bg-[#071426] ${
          cover
            ? 'w-full min-h-[140px] rounded-xl'
            : 'w-36 rounded-full border-4 border-[#e5bb64]'
        }`}
        style={{ aspectRatio: cover ? '8/3' : '1/1' }}
      >
        {preview ? (
          <img
            src={preview}
            alt={label}
            className="absolute inset-0 h-full w-full object-cover"
            style={{
              objectPosition: `${source ? x : 50}% ${source ? y : 50}%`,
              transform: `scale(${source ? zoom : 1})`,
              transformOrigin: `${x}% ${y}%`
            }}
            onError={() => setMessage(
              'Impossible de lire cette image. Essayez une autre photo JPG ou PNG.'
            )}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Camera size={34} className="text-[#e5bb64]" />
          </div>
        )}
      </div>

      <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#e5bb64] p-3 font-semibold text-[#071426]">
        <Camera size={19} />
        Choisir une photo
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={e => {
            selectFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>

      <p className="mt-2 text-center text-xs text-slate-400">
        JPG, PNG, WebP · Maximum 10 Mo
      </p>

      {source && (
        <div className="mt-4 space-y-3">
          <label className="block">
            Zoom
            <input type="range" min="1" max="3" step="0.05"
              value={zoom}
              onChange={e => setZoom(Number(e.target.value))}
              className="block w-full accent-[#e5bb64]" />
          </label>

          <label className="block">
            Position horizontale
            <input type="range" min="0" max="100"
              value={x}
              onChange={e => setX(Number(e.target.value))}
              className="block w-full accent-[#e5bb64]" />
          </label>

          <label className="block">
            Position verticale
            <input type="range" min="0" max="100"
              value={y}
              onChange={e => setY(Number(e.target.value))}
              className="block w-full accent-[#e5bb64]" />
          </label>

          <button type="button" onClick={validatePhoto}
            className="w-full rounded-xl border border-[#e5bb64] p-3 text-[#e5bb64]">
            Valider le cadrage
          </button>
        </div>
      )}

      {preview && (
        <button type="button"
          onClick={() => {
            setSource('');
            setRemoved(true);
            onChange(null);
            setMessage('Suppression prête à être enregistrée.');
          }}
          className="mt-4 flex items-center gap-2 text-red-400">
          <Trash2 size={16} /> Supprimer la photo
        </button>
      )}

      {message && (
        <p role="status" className="mt-3 rounded-lg bg-white/10 p-3 text-sm text-[#e5bb64]">
          {message}
        </p>
      )}
    </section>
  );
}

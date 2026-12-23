'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Check, Trash2 } from 'lucide-react';

export default function VoiceRecorder({
  onAudio,
  onError,
  onRecordingChange,
  disabled
}: {
  onAudio: (file: File) => void;
  onError: (message: string) => void;
  onRecordingChange: (value: boolean) => void;
  disabled?: boolean;
}) {

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const active = useRef(true);

  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;

      if (recorder.current?.state === 'recording') {
        recorder.current.stop();
      }

      stream.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }

    const preview = URL.createObjectURL(file);
    setUrl(preview);

    return () => URL.revokeObjectURL(preview);
  }, [file]);

  function stop() {
    if (recorder.current?.state === 'recording') {
      recorder.current.stop();
    }
  }

  async function start() {
    if (disabled || recording || starting) return;

    setStarting(true);
    onRecordingChange(true);

    try {
      if (!navigator.mediaDevices?.getUserMedia ||
          typeof MediaRecorder === 'undefined') {
        throw new Error();
      }

      const input = await navigator.mediaDevices
        .getUserMedia({ audio: true });

      if (!active.current) {
        input.getTracks().forEach(t => t.stop());
        return;
      }

      stream.current = input;

      const mime = [
        'audio/webm',
        'audio/mp4',
        'audio/ogg'
      ].find(type => MediaRecorder.isTypeSupported(type));

      if (!mime) throw new Error();

      const session = new MediaRecorder(input, {
        mimeType: mime,
        audioBitsPerSecond: 64000
      });

      recorder.current = session;

      const chunks: Blob[] = [];
      let total = 0;
      let exceeded = false;

      session.ondataavailable = e => {
        if (e.data.size) {
          chunks.push(e.data);
          total += e.data.size;

          if (total > 10 * 1024 * 1024) {
            exceeded = true;
            stop();
          }
        }
      };

      session.onstop = () => {
        input.getTracks().forEach(t => t.stop());

        if (!active.current) return;

        setRecording(false);
        onRecordingChange(false);

        if (exceeded || !total) {
          onError('Audio vide ou supérieur à 10 Mo.');
          return;
        }

        const type = session.mimeType.split(';')[0];

        const extension =
          type === 'audio/mp4' ? 'm4a' :
          type === 'audio/ogg' ? 'ogg' : 'webm';

        setFile(new File(
          chunks,
          `message-vocal.${extension}`,
          { type }
        ));
      };

      session.onerror = () => {
        input.getTracks().forEach(t => t.stop());
        if (!active.current) return;
        setRecording(false);
        onRecordingChange(false);
        onError('Erreur d’enregistrement.');
      };

      setFile(null);
      onError('');
      session.start(500);
      setRecording(true);

    } catch {
      stream.current?.getTracks().forEach(t => t.stop());
      if (active.current) {
        onRecordingChange(false);
        onError('Microphone indisponible.');
      }
    } finally {
      if (active.current) setStarting(false);
    }
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl
      bg-[#071426] p-3">

      <button
        type="button"
        disabled={starting || (disabled && !recording)}
        onClick={recording ? stop : start}
        className="flex items-center gap-2 text-[#e5bb64]"
      >
        {recording ? <Square size={20} /> : <Mic size={20} />}
        {recording ? 'Arrêter' :
          starting ? 'Patientez...' : 'Enregistrer ma voix'}
      </button>

      {recording && (
        <p className="text-sm text-red-400">
          ● Enregistrement en cours...
        </p>
      )}

      {file && url && (
        <div className="space-y-3">
          <audio src={url} controls className="w-full" />

          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onAudio(file);
                setFile(null);
              }}
              className="flex items-center gap-2 rounded-lg
                bg-[#e5bb64] px-4 py-2 text-[#071426]"
            >
              <Check size={18} /> Joindre
            </button>

            <button
              type="button"
              disabled={disabled}
              aria-label="Supprimer l'enregistrement"
              onClick={() => setFile(null)}
              className="text-red-400"
            >
              <Trash2 size={20} />
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

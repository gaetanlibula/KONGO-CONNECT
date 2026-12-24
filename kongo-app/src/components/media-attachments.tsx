'use client';

import { useState } from 'react';
import VoiceRecorder from '@/components/voice-recorder';

import {
  ImagePlus, Video, FileText,
  AudioLines, X, Paperclip, Plus
} from 'lucide-react';

import {
  MAX_ATTACHMENTS,
  validateForumMedia
} from '@/lib/forum-media';

type Props = {
  files: File[];
  onChange: (files: File[]) => void;
  isReply: boolean;
  disabled?: boolean;
  recording: boolean;
  onRecordingChange: (value: boolean) => void;
  onError: (message: string) => void;
};

export default function MediaAttachments({
  files,
  onChange,
  isReply,
  disabled,
  recording,
  onRecordingChange,
  onError
}: Props) {

  const [expanded, setExpanded] = useState(false);

  function addFiles(selected: FileList | null) {
    if (!selected || disabled) return;

    try {
      const next = [...files, ...Array.from(selected)];

      if (next.length > MAX_ATTACHMENTS) {
        throw new Error('Maximum 5 pièces jointes.');
      }

      next.forEach(file =>
        validateForumMedia(file, isReply)
      );

      onChange(next);
      setExpanded(false);
      onError('');

    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : 'Fichier non autorisé.'
      );
    }
  }

  const options = [
    {
      label: 'Photo',
      icon: ImagePlus,
      accept: 'image/jpeg,image/png,image/webp'
    },
    {
      label: 'Vidéo',
      icon: Video,
      accept: 'video/mp4,video/webm'
    },
    ...(!isReply ? [{
      label: 'PDF',
      icon: FileText,
      accept: 'application/pdf'
    }] : []),
    ...(isReply ? [{
      label: 'Audio',
      icon: AudioLines,
      accept: 'audio/webm,audio/mpeg,audio/mp4,audio/ogg,audio/wav'
    }] : [])
  ];

  return (
    <div className="mt-1 space-y-2">

      <button
        type="button"
        disabled={disabled || recording || files.length >= MAX_ATTACHMENTS}
        onClick={() => setExpanded(old => !old)}
        aria-expanded={expanded}
        aria-label="Ajouter une pièce jointe"
        className="inline-flex items-center justify-center
          rounded-full bg-[#071426] p-2
          text-[#e5bb64] disabled:opacity-40"
      >
        {expanded ? <X size={20} /> : <Plus size={20} />}
      </button>

      {expanded && (
      <div className="flex flex-wrap gap-2">

        {options.map(({ label, icon: Icon, accept }) => (
          <label
            key={label}
            className={`flex cursor-pointer items-center gap-2
              rounded-xl bg-[#071426] px-3 py-3 text-sm
              text-[#e5bb64] ${
                disabled || recording || files.length >= MAX_ATTACHMENTS
                  ? 'pointer-events-none opacity-40'
                  : ''
              }`}
          >
            <Icon size={21} />
            {label}

            <input
              type="file"
              multiple
              accept={accept}
              disabled={
                disabled || recording || files.length >= MAX_ATTACHMENTS
              }
              className="sr-only"
              onChange={e => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />

          </label>
        ))}

      </div>

      )}

      {isReply && (
        <VoiceRecorder
          disabled={disabled || files.length >= MAX_ATTACHMENTS}
          onError={onError}
          onRecordingChange={onRecordingChange}
          onAudio={file => {
            try {
              validateForumMedia(file, true);

              if (files.length >= MAX_ATTACHMENTS) {
                throw new Error('Maximum 5 pièces jointes.');
              }

              onChange([...files, file]);
              setExpanded(false);
              onError('');
            } catch (error) {
              onError(error instanceof Error
                ? error.message
                : 'Audio non autorisé.');
            }
          }}
        />
      )}

      {files.map((file, index) => (
        <div
          key={`${file.name}-${index}`}
          className="flex items-center gap-3
            rounded-xl bg-[#071426] p-3"
        >
          <Paperclip
            size={18}
            className="shrink-0 text-[#e5bb64]"
          />

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-white">
              {file.name}
            </p>

            <p className="text-xs text-slate-400">
              {(file.size / 1048576).toFixed(2)} Mo
            </p>
          </div>

          <button
            type="button"
            disabled={disabled || recording}
            aria-label="Retirer le fichier"
            onClick={() =>
              onChange(files.filter((_, i) => i !== index))
            }
            className="text-red-400 disabled:opacity-40"
          >
            <X size={20} />
          </button>
        </div>
      ))}

      <p className="text-xs text-slate-400">
        {files.length}/5 pièces jointes
      </p>

    </div>
  );
}

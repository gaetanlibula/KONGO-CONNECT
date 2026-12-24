'use client';

import { useState } from 'react';
import { Smile } from 'lucide-react';

const EMOJIS = [
  '😀', '😂', '😊', '😍', '❤️', '👍',
  '👎', '👏', '🙏', '🤝', '💡', '💪',
  '🎉', '🔥', '💼', '🚀', '✅', '😢',
  '😮', '🤔', '🌍', '💰', '⭐', '🏆',
  '🙌', '🤣', '😉', '😎', '💯', '🤗',
  '📈', '🤩', '😡', '🎯', '💵', '🌱'
];

export default function EmojiPicker({
  onSelect,
  disabled = false
}: {
  onSelect: (emoji: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">

      <button
        type="button"
        disabled={disabled}
        aria-label="Ajouter un emoji"
        aria-expanded={open}
        onClick={() => setOpen(old => !old)}
        className="p-2 text-[#e5bb64] disabled:opacity-40"
      >
        <Smile size={23} />
      </button>

      {open && !disabled && (
        <div
          className="absolute bottom-full left-0 z-30 mb-2
            grid w-56 grid-cols-6 gap-1 rounded-xl
            border border-white/20 bg-[#10243c] p-2 shadow-xl"
        >
          {EMOJIS.map(emoji => (
            <button
              type="button"
              key={emoji}
              aria-label={'Ajouter ' + emoji}
              onClick={() => {
                onSelect(emoji);
                setOpen(false);
              }}
              className="rounded-lg p-1 text-xl hover:bg-white/10"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

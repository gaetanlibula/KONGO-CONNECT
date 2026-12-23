'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Send } from 'lucide-react';
import { Mic, Volume2, Square, Languages, Copy } from 'lucide-react';
import { LANGUAGES } from '@/lib/languages';

type VoiceRecognition = {
  lang: string;
  continuous: boolean;
  maxAlternatives: number;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>
  }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

export default function LanguageTools() {
  const router = useRouter();
  const [language, setLanguage] = useState('fr');
  const [content, setContent] = useState('');
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState('');
  const [speed, setSpeed] = useState(1);

  const recognition = useRef<VoiceRecognition | null>(null);

  const locale = LANGUAGES.find(
    item => item[0] === language
  )?.[2] || 'fr-FR';

  useEffect(() => {
    return () => {
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  function startListening() {
    if (listening) return;

    const browser = window as unknown as {
      SpeechRecognition?: new () => VoiceRecognition;
      webkitSpeechRecognition?: new () => VoiceRecognition;
    };

    const Recognition = browser.SpeechRecognition
      || browser.webkitSpeechRecognition;

    if (!Recognition) {
      setMessage('La reconnaissance vocale est indisponible dans ce navigateur.');
      return;
    }

    const session = new Recognition();

    session.lang = locale;
    session.continuous = true;
    session.maxAlternatives = 3;
    session.interimResults = false;
    let processedResults = 0;

    session.onresult = event => {
      const result = Array.from(event.results)
        .slice(processedResults)
        .map(item => item[0].transcript)
        .join(' ');

      processedResults = event.results.length;
      if (result.trim()) {
        setContent(old => (old + ' ' + result).trim());
      }
      setMessage('Transcription terminée.');
    };

    session.onerror = () => {
      setMessage('Microphone inaccessible ou langue non prise en charge.');
      setListening(false);
    };

    session.onend = () => setListening(false);

    recognition.current = session;

    try {
      session.start();
      setListening(true);
      setMessage('Parlez maintenant...');
    } catch {
      setListening(false);
      setMessage('Impossible de démarrer le microphone.');
    }
  }

  function speak() {
    if (!content.trim()) return;

    if (!window.speechSynthesis) {
      setMessage('Lecture audio indisponible.');
      return;
    }

    const voices = window.speechSynthesis.getVoices();

    const voice = voices.find(
      v => v.lang.toLowerCase() === locale.toLowerCase()
    ) || voices.find(
      v => v.lang.split('-')[0] === locale.split('-')[0]
    );

    if (!voice) {
      setMessage('Aucune voix disponible pour cette langue sur cet appareil.');
      return;
    }

    const audio = new SpeechSynthesisUtterance(content);

    audio.lang = locale;
    audio.voice = voice;
    audio.rate = speed;

    audio.onerror = () => {
      setMessage('Impossible de lire ce texte.');
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(audio);
    setMessage('');
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(content);
      setMessage('Texte copié.');
    } catch {
      setMessage('Copie indisponible.');
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#10243c] p-5">

      <h2 className="flex items-center gap-3 text-xl font-bold text-[#e5bb64]">
        <Languages size={26} />
        Parler, écrire et écouter
      </h2>

      <label className="block">
        Choisissez votre langue

        <select
          value={language}
          disabled={listening}
          onChange={e => setLanguage(e.target.value)}
          className="mt-2 w-full rounded-xl bg-[#071426] p-3 text-white"
        >
          {LANGUAGES.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>

      <textarea
        value={content}
        onChange={e => setContent(e.target.value)}
        rows={6}
        maxLength={5000}
        placeholder="Écrivez votre texte ou utilisez le microphone..."
        className="w-full rounded-xl border border-white/10 bg-[#071426] p-4 text-white"
      />

      <button
        type="button"
        disabled={!content.trim() || listening}
        onClick={() => {
          window.speechSynthesis?.cancel();
          const params = new URLSearchParams({
            q: content.trim()
          });
          router.push('/recherche?' + params.toString());
        }}
        className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#e5bb64] p-4 font-bold text-[#071426] disabled:opacity-40"
      >
        <Send size={22} />
        Envoyer vers la recherche
      </button>

      <div className="grid grid-cols-2 gap-3">

        <button
          type="button"
          onClick={listening
            ? () => recognition.current?.stop()
            : startListening}
          className="flex flex-col items-center gap-2 rounded-xl bg-[#e5bb64] p-5 font-bold text-[#071426]"
        >
          {listening ? <Square size={28} /> : <Mic size={28} />}
          {listening ? 'Arrêter' : 'Parler'}
        </button>

        <button
          type="button"
          onClick={speak}
          disabled={!content.trim()}
          className="flex flex-col items-center gap-2 rounded-xl bg-[#e5bb64] p-5 font-bold text-[#071426] disabled:opacity-40"
        >
          <Volume2 size={28} />
          Écouter
        </button>

      </div>

      <label className="block text-sm">
        Vitesse de lecture : {speed}×

        <input
          type="range"
          min="0.5"
          max="1.5"
          step="0.1"
          value={speed}
          onChange={e => setSpeed(Number(e.target.value))}
          className="mt-2 block w-full accent-[#e5bb64]"
        />
      </label>

      <div className="flex flex-wrap gap-3">

        <button
          type="button"
          onClick={() => window.speechSynthesis?.cancel()}
          className="rounded-lg bg-[#071426] p-3 text-[#e5bb64]"
        >
          Arrêter la lecture
        </button>

        <button
          type="button"
          onClick={copyText}
          disabled={!content.trim()}
          className="flex items-center gap-2 rounded-lg bg-[#071426] p-3 text-[#e5bb64]"
        >
          <Copy size={18} /> Copier
        </button>

        <button
          type="button"
          disabled={listening}
          onClick={() => {
            window.speechSynthesis?.cancel();
            setContent('');
            setMessage('');
          }}
          className="rounded-lg bg-[#071426] p-3 text-slate-300"
        >
          Effacer
        </button>

      </div>

      {message && (
        <p role="status" className="rounded-lg bg-[#071426] p-3 text-[#e5bb64]">
          {message}
        </p>
      )}

      <p className="text-xs text-slate-400">
        Les fonctions vocales dépendent des langues disponibles
        sur votre appareil et votre navigateur. La reconnaissance
        vocale peut transmettre votre audio au service du navigateur.
      </p>

    </section>
  );
}

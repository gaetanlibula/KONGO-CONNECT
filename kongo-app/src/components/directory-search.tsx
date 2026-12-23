'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { UserRound, MapPin, Briefcase, Mic, Square, Volume2, Send, Languages } from 'lucide-react';
import { LANGUAGES } from '@/lib/languages';
import { speakText } from '@/lib/speech';
import { createClient } from '@/lib/supabase';
import { COUNTRIES } from '@/lib/countries';
import { SECTORS } from '@/lib/sectors';

type RecognitionSession = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>
  }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

type Member = {
  id: string;
  full_name: string;
  headline: string;
  city: string;
  country_code: string;
  sectors: string[] | null;
  avatar_path: string | null;
  avatarUrl?: string;
};

export default function DirectorySearch({
  investorsOnly = false,
  mySectors = [],
  myCountry = ''
}: {
  investorsOnly?: boolean;
  mySectors?: string[];
  myCountry?: string;
} = {}) {
  const params = useSearchParams();
  const [term, setTerm] = useState(
    (params.get('q') || '').slice(0, 100)
  );
  const [language, setLanguage] = useState('fr');
  const [listening, setListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState('');
  const recognition = useRef<RecognitionSession | null>(null);

  const locale = LANGUAGES.find(
    item => item[0] === language
  )?.[2] || 'fr-FR';

  useEffect(() => {
    window.speechSynthesis?.getVoices();

    return () => {
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  function dictate() {
    if (listening) {
      recognition.current?.stop();
      return;
    }

    const browser = window as unknown as {
      SpeechRecognition?: new () => RecognitionSession;
      webkitSpeechRecognition?: new () => RecognitionSession;
    };

    const Recognition = browser.SpeechRecognition
      || browser.webkitSpeechRecognition;

    if (!Recognition) {
      setVoiceMessage('Microphone non compatible avec ce navigateur.');
      return;
    }

    window.speechSynthesis?.cancel();

    const session = new Recognition();

    session.lang = locale;
    session.continuous = false;
    session.interimResults = false;

    session.onresult = event => {
      const text = Array.from(event.results)
        .map(item => item[0].transcript)
        .join(' ');

      setTerm(text.slice(0, 100));
      setVoiceMessage('Corrigez le texte si nécessaire, puis envoyez.');
    };

    session.onend = () => setListening(false);

    session.onerror = () => {
      setVoiceMessage('Microphone inaccessible ou langue non reconnue.');
      setListening(false);
    };

    recognition.current = session;

    try {
      session.start();
      setListening(true);
      setVoiceMessage('Parlez maintenant...');
    } catch {
      setListening(false);
      setVoiceMessage('Impossible de démarrer le microphone.');
    }
  }

  const [country, setCountry] = useState('');
  const [commonOnly, setCommonOnly] = useState(false);
  const [sector, setSector] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [message, setMessage] = useState('');

  const style = 'w-full rounded-xl border border-white/10 bg-[#071426] p-3 text-white';

  const automaticSearch = useRef('');

  useEffect(() => {
    const keyword = params.get('q')?.trim();

    if (keyword && automaticSearch.current !== keyword) {
      automaticSearch.current = keyword;
      void search(undefined, keyword);
    }
  }, [params]);

  async function search(
    event?: FormEvent<HTMLFormElement>,
    automaticTerm?: string
  ) {
    event?.preventDefault();
    if (loading) return;

    setLoading(true);
    setMessage('');

    try {
      const supabase = createClient();

      let query = supabase
        .from('profiles')
        .select('id, full_name, headline, city, country_code, sectors, avatar_path')
        .eq('directory_visible', true);

      if (investorsOnly) {
        query = query.contains(
          'professional_roles',
          ['investisseur']
        );
      }

      if (commonOnly && mySectors.length) {
        query = query.overlaps('sectors', mySectors);
      }





      if (country) {
        query = query.eq('country_code', country);
      }

      if (sector) {
        query = query.contains('sectors', [sector]);
      }

      const keyword = (automaticTerm ?? term).trim()
        .replace(/[,%_().\\"]/g, ' ')
        .trim();

      if (keyword) {
        query = query.or(
          `full_name.ilike.%${keyword}%,headline.ilike.%${keyword}%,city.ilike.%${keyword}%`
        );
      }

      const { data, error } = await query
        .order('full_name')
        .limit(50);

      if (error) throw error;

      const results = await Promise.all(
        (data || []).map(async (member) => {
          let avatarUrl: string | undefined;

          if (member.avatar_path) {
            const { data: image } = await supabase.storage
              .from('kc-avatars')
              .createSignedUrl(member.avatar_path, 900);

            avatarUrl = image?.signedUrl;
          }

          return { ...member, avatarUrl };
        })
      );

      setMembers(results);
      setSearched(true);
    } catch {
      setMembers([]);
      setMessage('Recherche impossible. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">

      <form onSubmit={event => search(event)}
        className="space-y-4 rounded-2xl border border-white/10 bg-[#10243c] p-5">

        <label className="flex items-center gap-3">
          <Languages size={23} className="shrink-0 text-[#e5bb64]" />
          <select
            aria-label="Langue de recherche"
            value={language}
            disabled={listening}
            onChange={e => setLanguage(e.target.value)}
            className={style}
          >
            {LANGUAGES.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-[#071426] p-2">

          <input
            aria-label="Recherche écrite ou vocale"
            className="min-w-0 flex-1 bg-transparent p-2 text-white outline-none"
            placeholder="Écrivez ou parlez..."
            value={term}
            maxLength={100}
            onChange={e => setTerm(e.target.value)}
          />

          <button
            type="button"
            aria-label="Écouter le texte"
            title="Écouter"
            disabled={listening || !term.trim()}
            onClick={() => speakText(term, locale, 1, setVoiceMessage)}
            className="shrink-0 p-2 text-[#e5bb64] disabled:opacity-40"
          >
            <Volume2 size={22} />
          </button>

          <button
            type="button"
            aria-label={listening ? 'Arrêter le microphone' : 'Parler'}
            title="Microphone"
            onClick={dictate}
            className="shrink-0 p-2 text-[#e5bb64]"
          >
            {listening ? <Square size={22} /> : <Mic size={22} />}
          </button>

          <button
            type="submit"
            aria-label="Envoyer la recherche"
            title="Envoyer"
            disabled={loading || listening}
            className="shrink-0 rounded-lg bg-[#e5bb64] p-3 text-[#071426] disabled:opacity-40"
          >
            <Send size={20} />
          </button>

        </div>

        {voiceMessage && (
          <p role="status" className="text-sm text-[#e5bb64]">
            {voiceMessage}
          </p>
        )}

        {loading && (
          <p role="status">Recherche en cours...</p>
        )}

        {investorsOnly && (
          <div className="space-y-3">

            <label className="flex items-center gap-3 rounded-xl bg-[#071426] p-3">
              <input
                type="checkbox"
                checked={commonOnly}
                disabled={!mySectors.length}
                onChange={e => setCommonOnly(e.target.checked)}
                className="h-5 w-5 accent-[#e5bb64]"
              />
              Investisseurs de mes secteurs
            </label>

            {myCountry && (
              <label className="flex items-center gap-3 rounded-xl bg-[#071426] p-3">
                <input
                  type="checkbox"
                  checked={country === myCountry}
                  onChange={e =>
                    setCountry(e.target.checked ? myCountry : '')
                  }
                  className="h-5 w-5 accent-[#e5bb64]"
                />
                Investisseurs dans mon pays
              </label>
            )}

          </div>
        )}


        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            Pays
            <select className={style + ' mt-2'}
              value={country}
              onChange={e => setCountry(e.target.value)}>
              <option value="">Tous les pays</option>
              {COUNTRIES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            Secteur d’activité
            <select className={style + ' mt-2'}
              value={sector}
              onChange={e => setSector(e.target.value)}>
              <option value="">Tous les secteurs</option>
              {SECTORS.map(name => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>


      </form>

      {message && (
        <p role="alert" className="text-red-400">{message}</p>
      )}

      {searched && !message && (
        <p className="text-slate-300">
          {members.length} profil(s) affiché(s)
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">

        {members.map(member => (
          <article key={member.id}
            className="rounded-2xl border border-white/10 bg-[#10243c] p-5">

            <div className="flex items-center gap-4">

              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#e5bb64] bg-[#071426]">
                {member.avatarUrl ? (
                  <img src={member.avatarUrl}
                    alt={member.full_name}
                    className="h-full w-full object-cover" />
                ) : (
                  <UserRound size={28} className="text-[#e5bb64]" />
                )}
              </div>

              <div className="min-w-0">
                <h2 className="break-words font-bold text-white">
                  {member.full_name || 'Membre KONGO CONNECT'}
                </h2>
                <p className="text-sm text-[#e5bb64]">
                  {member.headline}
                </p>
              </div>

            </div>

            <p className="mt-4 flex items-center gap-2 text-sm text-slate-300">
              <MapPin size={16} />
              {[
                member.city,
                COUNTRIES.find(c => c[0] === member.country_code)?.[1]
              ].filter(Boolean).join(' · ')}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {member.sectors?.map(name => (
                <span key={name}
                  className="flex items-center gap-1 rounded-full bg-[#071426] px-3 py-1 text-xs text-[#e5bb64]">
                  <Briefcase size={12} />
                  {name}
                </span>
              ))}
            </div>

          </article>
        ))}

      </div>

      {searched && !members.length && !message && (
        <p className="py-8 text-center text-slate-400">
          Aucun membre ne correspond à votre recherche.
        </p>
      )}

    </div>
  );
}

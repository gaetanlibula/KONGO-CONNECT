'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, UserRound, MapPin, Briefcase } from 'lucide-react';
import { createClient } from '@/lib/supabase';
import { COUNTRIES } from '@/lib/countries';
import { SECTORS } from '@/lib/sectors';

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

export default function DirectorySearch() {
  const params = useSearchParams();
  const [term, setTerm] = useState(
    (params.get('q') || '').slice(0, 100)
  );
  const [country, setCountry] = useState('');
  const [sector, setSector] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [message, setMessage] = useState('');

  const style = 'w-full rounded-xl border border-white/10 bg-[#071426] p-3 text-white';

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setMessage('');

    try {
      const supabase = createClient();

      let query = supabase
        .from('profiles')
        .select('id, full_name, headline, city, country_code, sectors, avatar_path')
        .eq('directory_visible', true);

      if (country) {
        query = query.eq('country_code', country);
      }

      if (sector) {
        query = query.contains('sectors', [sector]);
      }

      const keyword = term.trim()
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

      <form onSubmit={search}
        className="space-y-4 rounded-2xl border border-white/10 bg-[#10243c] p-5">

        <label className="block">
          Nom, profession ou ville
          <input
            className={style + ' mt-2'}
            placeholder="Rechercher un entrepreneur..."
            value={term}
            maxLength={100}
            onChange={e => setTerm(e.target.value)}
          />
        </label>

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

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5bb64] p-3 font-bold text-[#071426] disabled:opacity-50"
        >
          <Search size={20} />
          {loading ? 'Recherche en cours...' : 'Rechercher'}
        </button>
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

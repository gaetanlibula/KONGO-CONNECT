'use client';

import { useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase';
import { COUNTRIES } from '@/lib/countries';
import { SECTORS } from '@/lib/sectors';

type Profile = {
  full_name: string;
  headline: string;
  country_code: string | null;
  city: string;
  sector: string;
  sectors?: string[];
  bio: string;
  directory_visible: boolean;
};

export default function ProfileForm({
  initialProfile, userId
}: {
  initialProfile: Profile;
  userId: string;
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [sectors, setSectors] = useState<string[]>(
    initialProfile.sectors?.length
      ? initialProfile.sectors
      : initialProfile.sector
        ? [initialProfile.sector.toUpperCase()]
        : []
  );
  const [countrySearch, setCountrySearch] = useState('');
  const [sectorSearch, setSectorSearch] = useState('');
  const [otherSector, setOtherSector] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const normalize = (value: string) =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const style =
    'w-full rounded-xl border border-white/20 bg-[#071426] p-3 text-white';

  const fields = [
    { key: 'full_name', label: 'Nom complet', max: 120 },
    { key: 'headline', label: 'Profession', max: 180 },
    { key: 'city', label: 'Ville', max: 100 },
  ] as const;

  function toggleSector(sector: string) {
    setSectors(old =>
      old.includes(sector)
        ? old.filter(s => s !== sector)
        : old.length < 5 ? [...old, sector] : old
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    if (!profile.full_name.trim() || !profile.country_code ||
        sectors.length < 1 || sectors.length > 5) {
      setMessage('Renseignez votre nom, votre pays et 1 à 5 secteurs.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: profile.full_name.trim().toUpperCase(),
          headline: profile.headline.trim().toUpperCase(),
          country_code: profile.country_code,
          city: profile.city.trim().toUpperCase(),
          sector: sectors[0].slice(0, 100),
          sectors,
          bio: profile.bio.trim(),
          directory_visible: profile.directory_visible,
        })
        .eq('id', userId)
        .select('id')
        .single();

      if (error) throw error;
      window.location.replace('/profil');
    } catch {
      setMessage('Enregistrement impossible. Veuillez réessayer.');
      setLoading(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-7 space-y-5">
      <fieldset disabled={loading} className="space-y-5">
        {fields.map(field => (
          <div key={field.key}>
            <label htmlFor={field.key} className="mb-2 block">
              {field.label}
            </label>
            <input id={field.key} className={style}
              maxLength={field.max}
              required={field.key === 'full_name'}
              value={profile[field.key]}
              onChange={e => setProfile(old => ({
                ...old, [field.key]: e.target.value.toUpperCase()
              }))}
            />
          </div>
        ))}

        <div>
          <label htmlFor="country-search" className="mb-2 block">
            Pays de résidence
          </label>
          <input id="country-search" className={style}
            placeholder="Rechercher votre pays..."
            value={countrySearch}
            onChange={e => setCountrySearch(e.target.value)}
          />
          {profile.country_code && (
            <p className="my-2 text-emerald-400">
              ✓ {COUNTRIES.find(c => c[0] === profile.country_code)?.[1]
                || profile.country_code}
            </p>
          )}
          <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-white/10">
            {COUNTRIES.filter(([code, name]) =>
              normalize(name).includes(normalize(countrySearch)) ||
              normalize(code) === normalize(countrySearch)
            ).map(([code, name]) => (
              <button type="button" key={code}
                aria-pressed={profile.country_code === code}
                onClick={() => {
                  setProfile(old => ({ ...old, country_code: code }));
                  setCountrySearch(name);
                }}
                className="block w-full border-b border-white/10 p-3 text-left hover:bg-white/10">
                {name} {profile.country_code === code ? '✓' : ''}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="sector-search">Secteurs d’activité</label>
            <span className="text-[#e5bb64]">{sectors.length}/5</span>
          </div>
          <p className="my-2 text-sm text-slate-400">
            Sélectionnez entre un et cinq secteurs.
          </p>

          <div className="mb-3 flex flex-wrap gap-2">
            {sectors.map(sector => (
              <button type="button" key={sector}
                aria-label={'Retirer ' + sector}
                onClick={() => toggleSector(sector)}
                className="rounded-full bg-[#e5bb64] px-3 py-2 text-sm text-[#071426]">
                {sector} ×
              </button>
            ))}
          </div>

          <input id="sector-search" className={style}
            placeholder="Rechercher un secteur..."
            value={sectorSearch}
            onChange={e => setSectorSearch(e.target.value)}
          />

          <div className="mt-3 max-h-60 overflow-y-auto space-y-2">
            {SECTORS.filter(sector =>
              sector !== 'AUTRE' &&
              normalize(sector).includes(normalize(sectorSearch))
            ).map(sector => (
              <label key={sector}
                className="flex items-center gap-3 rounded-lg bg-white/5 p-3">
                <input type="checkbox"
                  checked={sectors.includes(sector)}
                  disabled={sectors.length >= 5 && !sectors.includes(sector)}
                  onChange={() => toggleSector(sector)}
                />
                {sector}
              </label>
            ))}
          </div>

          <div className="mt-3 flex gap-2">
            <input className={style} maxLength={100}
              aria-label="Autre secteur"
              placeholder="Autre secteur..."
              value={otherSector}
              onChange={e => setOtherSector(e.target.value.toUpperCase())}
            />
            <button type="button"
              disabled={sectors.length >= 5 || !otherSector.trim()}
              onClick={() => {
                const value = otherSector.trim();
                setSectors(old =>
                  old.length < 5 && !old.includes(value)
                    ? [...old, value] : old
                );
                setOtherSector('');
              }}
              className="rounded-xl bg-[#e5bb64] px-3 text-[#071426] disabled:opacity-40">
              Ajouter
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="bio" className="mb-2 block">
            Biographie professionnelle
          </label>
          <textarea id="bio" rows={5} maxLength={3000}
            lang="fr" spellCheck={true}
            autoCorrect="on" autoCapitalize="sentences"
            className={style}
            value={profile.bio}
            onChange={e => setProfile(old => ({
              ...old, bio: e.target.value
            }))}
          />
        </div>

        <label className="flex items-start gap-3 text-slate-300">
          <input type="checkbox"
            checked={profile.directory_visible}
            onChange={e => setProfile(old => ({
              ...old, directory_visible: e.target.checked
            }))}
          />
          Rendre mon profil visible dans l’annuaire des entrepreneurs
        </label>

        <button type="submit" disabled={loading}
          className="w-full rounded-xl bg-[#e5bb64] p-4 font-bold text-[#071426]">
          {loading ? 'Enregistrement…' : 'Enregistrer mon profil'}
        </button>
      </fieldset>

      {message && <p role="alert" className="text-red-400">{message}</p>}
    </form>
  );
}

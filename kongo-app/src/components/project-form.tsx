'use client';

import { useState, type FormEvent } from 'react';
import { Briefcase, ShieldCheck, Save } from 'lucide-react';
import { createClient } from '@/lib/supabase';
import { SECTORS } from '@/lib/sectors';
import { COUNTRIES } from '@/lib/countries';

export default function ProjectForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [visibility, setVisibility] = useState('private');
  const [success, setSuccess] = useState(false);

  const field = 'mt-2 w-full rounded-xl border border-white/10 bg-[#071426] p-3 text-white';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) return;

    const form = event.currentTarget;
    const data = new FormData(form);

    const value = (name: string) =>
      String(data.get(name) || '').trim();

    setBusy(true);
    setMessage('');
    setSuccess(false);

    try {
      const supabase = createClient();

      const { error } = await supabase
        .from('projects')
        .insert({
          title: value('title'),
          description: value('description'),
          sector: value('sector'),
          country_code: value('country') || null,
          city: value('city'),
          stage: value('stage'),
          looking_for: value('looking_for'),
          budget: value('budget')
            ? Number(value('budget')) : null,
          funding_requested: value('funding')
            ? Number(value('funding')) : null,
          currency: value('currency'),
          visibility,
          status: visibility === 'public'
            ? 'published' : 'draft'
        });

      if (error) throw error;

      setSuccess(true);
      setMessage(
        visibility === 'public'
          ? 'Projet publié avec succès.'
          : 'Projet enregistré en toute confidentialité.'
      );

      form.reset();
      setVisibility('private');

    } catch (error) {
      console.warn('KONGO - Projet', error);
      setMessage('Enregistrement impossible. Veuillez réessayer.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">

      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#10243c] p-5">

        <h2 className="flex items-center gap-3 text-xl font-bold text-[#e5bb64]">
          <Briefcase size={24} />
          Mon projet professionnel
        </h2>

        <label className="block">
          Titre du projet
          <input name="title" required minLength={3}
            maxLength={160} className={field}
            placeholder="Nom de votre projet" />
        </label>

        <label className="block">
          Secteur d’activité
          <select name="sector" required className={field}>
            <option value="">Sélectionner</option>
            {SECTORS.map(sector => (
              <option key={sector}>{sector}</option>
            ))}
          </select>
        </label>

        <label className="block">
          Description du projet
          <textarea name="description" required rows={5}
            maxLength={12000} className={field}
            placeholder="Présentez votre projet..." />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">

          <label>
            Pays
            <select name="country" required className={field}>
              <option value="">Sélectionner</option>
              {COUNTRIES.map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </select>
          </label>

          <label>
            Ville
            <input name="city" maxLength={100}
              className={field} />
          </label>

        </div>

        <label className="block">
          État d’avancement
          <select name="stage" className={field}>
            <option value="idea">Idée</option>
            <option value="prototype">Prototype</option>
            <option value="active">Projet actif</option>
            <option value="growing">En développement</option>
          </select>
        </label>

      </section>

      <section className="space-y-4 rounded-2xl bg-[#10243c] p-5">

        <h2 className="text-xl font-bold text-[#e5bb64]">
          Financement et partenariats
        </h2>

        <label className="block">
          Devise
          <select name="currency" className={field}>
            <option value="USD">USD</option>
            <option value="CDF">CDF</option>
            <option value="EUR">EUR</option>
            <option value="XAF">XAF</option>
            <option value="XOF">XOF</option>
            <option value="ZAR">ZAR</option>
          </select>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Budget total
            <input name="budget" type="number"
              min="0" step="0.01" className={field} />
          </label>

          <label>
            Financement recherché
            <input name="funding" type="number"
              min="0" step="0.01" className={field} />
          </label>
        </div>

        <label className="block">
          Partenaires et ressources recherchés
          <textarea name="looking_for" rows={3}
            maxLength={2000} className={field} />
        </label>

      </section>

      <section className="space-y-3 rounded-2xl border border-[#e5bb64]/40 bg-[#10243c] p-5">

        <h2 className="flex items-center gap-2 text-xl font-bold text-[#e5bb64]">
          <ShieldCheck />
          Confidentialité
        </h2>

        {[
          ['private', 'Projet confidentiel'],
          ['public', 'Projet visible par les membres'],
          ['restricted', 'Accès restreint — privé pour le moment']
        ].map(([code, label]) => (
          <label key={code}
            className="flex items-center gap-3 rounded-xl bg-[#071426] p-3">
            <input type="radio" name="visibility"
              checked={visibility === code}
              onChange={() => setVisibility(code)}
              className="accent-[#e5bb64]" />
            {label}
          </label>
        ))}

      </section>

      {message && (
        <p role="status" className={
          success ? 'text-emerald-400' : 'text-red-400'
        }>
          {message}
        </p>
      )}

      <button type="submit" disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5bb64] p-4 font-bold text-[#071426] disabled:opacity-50">
        <Save size={20} />
        {busy ? 'Enregistrement...' : 'Enregistrer mon projet'}
      </button>

    </form>
  );
}

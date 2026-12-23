'use client';

import { useState } from 'react';
import {
  Newspaper, Globe, TrendingUp, Handshake,
  ImageIcon, Video, BriefcaseBusiness
} from 'lucide-react';

const tabs = [
  { name: 'Publications', icon: Newspaper },
  { name: 'Actualités', icon: Globe },
  { name: 'Investissements', icon: TrendingUp },
  { name: 'Expériences', icon: Handshake },
];

export default function SocialFeed() {
  const [active, setActive] = useState('Publications');

  return (
    <section className="mx-auto max-w-3xl space-y-5 px-4 py-6">

      <div className="rounded-2xl border border-white/10 bg-[#10243c] p-4">
        <p className="rounded-xl bg-[#071426] p-4 text-slate-400">
          Partagez votre idée ou votre projet…
        </p>
        <p className="mt-2 text-xs text-slate-400">
          Publication bientôt disponible
        </p>

        <div className="mt-4 flex justify-around text-sm text-[#e5bb64]">
          <span className="flex items-center gap-2">
            <ImageIcon size={19} /> Photo
          </span>
          <span className="flex items-center gap-2">
            <Video size={19} /> Vidéo
          </span>
          <span className="flex items-center gap-2">
            <BriefcaseBusiness size={19} /> Projet
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tabs.map(({ name, icon: Icon }) => (
          <button type="button" key={name}
            aria-pressed={active === name}
            onClick={() => setActive(name)}
            className={`flex flex-col items-center gap-2 rounded-xl p-4 text-xs font-semibold sm:text-sm ${
              active === name
                ? 'bg-[#e5bb64] text-[#071426]'
                : 'bg-[#10243c] text-[#e5bb64]'
            }`}>
            <Icon size={24} />
            {name}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#10243c] p-6">
        {active === 'Publications' && (
          <>
            <Newspaper className="mb-3 text-[#e5bb64]" size={30} />
            <h2 className="text-xl font-semibold">Fil d’actualité</h2>
            <p className="mt-3 text-slate-300">
              Les publications des entrepreneurs apparaîtront ici après
              l’activation du module de publication.
            </p>
          </>
        )}

        {active === 'Actualités' && (
          <>
            <Globe className="mb-3 text-[#e5bb64]" size={30} />
            <h2 className="text-xl font-semibold">Actualités économiques</h2>
            <p className="mt-3 text-slate-300">
              Informations économiques africaines et internationales.
              Les sources officielles seront connectées prochainement.
            </p>
          </>
        )}

        {active === 'Investissements' && (
          <>
            <TrendingUp className="mb-3 text-[#e5bb64]" size={30} />
            <h2 className="text-xl font-semibold">Opportunités d’investissement</h2>
            <p className="mt-3 text-slate-300">
              Financements, appels à projets et partenariats professionnels.
              Aucune offre n’est encore publiée.
            </p>
          </>
        )}

        {active === 'Expériences' && (
          <>
            <Handshake className="mb-3 text-[#e5bb64]" size={30} />
            <h2 className="text-xl font-semibold">Expériences et connexions</h2>
            <p className="mt-3 text-slate-300">
              Découvrez prochainement des entrepreneurs, mentors
              et investisseurs partageant vos secteurs d’activité.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

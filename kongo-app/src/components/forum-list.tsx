import Link from 'next/link';
import { MessagesSquare, ChevronRight, Users } from 'lucide-react';

export type Forum = {
  id: string;
  name: string;
  description: string;
  sector: string;
};

export default function ForumList({
  forums,
  sectors,
  joinedIds
}: {
  forums: Forum[];
  sectors: string[];
  joinedIds: string[];
}) {

  const normalize = (value: string) =>
    value.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase();

  const mine = forums.filter(forum =>
    sectors.some(sector =>
      normalize(sector) === normalize(forum.sector)
    )
  );

  const joined = forums.filter(forum =>
    joinedIds.includes(forum.id)
  );

  const others = forums.filter(forum =>
    !mine.some(item => item.id === forum.id)
    && !joinedIds.includes(forum.id)
  );

  function card(forum: Forum) {
    return (
      <Link key={forum.id}
        href={`/forums/${forum.id}`}
        className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#10243c] p-5 hover:border-[#e5bb64]/50">

        <MessagesSquare size={30}
          className="shrink-0 text-[#e5bb64]" />

        <div className="min-w-0 flex-1">

          <h3 className="font-bold text-white">
            {forum.name}
          </h3>

          <p className="mt-1 text-sm text-slate-400">
            {joinedIds.includes(forum.id)
              ? 'Membre de cette communauté'
              : 'Découvrir la communauté'}
          </p>

        </div>

        <ChevronRight size={22}
          className="shrink-0 text-[#e5bb64]" />

      </Link>
    );
  }

  return (
    <div className="space-y-8">

      {joined.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold text-[#e5bb64]">
            Mes communautés
          </h2>
          {joined.map(card)}
        </section>
      )}

      <section className="space-y-3">

        <h2 className="flex items-center gap-2 text-xl font-bold text-[#e5bb64]">
          <Users size={24} />
          Forums de mes secteurs
        </h2>

        {mine.length ? mine.map(card) : (
          <p className="text-slate-400">
            Aucun forum correspondant à vos secteurs.
          </p>
        )}

      </section>

      <section className="space-y-3">

        <h2 className="text-xl font-bold">
          Découvrir les autres forums
        </h2>

        <div className="grid gap-3 sm:grid-cols-2">
          {others.map(card)}
        </div>

      </section>

    </div>
  );
}

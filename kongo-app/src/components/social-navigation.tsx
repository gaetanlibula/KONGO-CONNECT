'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  House, Users, MessagesSquare, Handshake,
  CirclePlus, MessageCircle
} from 'lucide-react';

const items = [
  { label: 'Accueil', href: '/espace-membre', icon: House, ready: true },
  { label: 'Réseau', href: '/reseau', icon: Users, ready: false },
  { label: 'Forums', href: '/forums', icon: MessagesSquare, ready: false },
  { label: 'Investisseurs', href: '/investisseurs', icon: Handshake, ready: false },
  { label: 'Publier', href: '/publier', icon: CirclePlus, ready: false },
  { label: 'Messages', href: '/messages', icon: MessageCircle, ready: false },
];

export default function SocialNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navigation principale"
      className="border-y border-white/10 bg-[#10243c]">
      <div className="mx-auto grid max-w-5xl grid-cols-6 py-3">
        {items.map(({ label, href, icon: Icon, ready }) => {
          const selected =
            pathname === href || pathname.startsWith(href + '/');

          const style = `flex flex-col items-center gap-2 px-1 py-2 text-[10px] sm:text-sm ${
            selected ? 'text-[#e5bb64]' : 'text-slate-300'
          }`;

          return ready ? (
            <Link key={href} href={href}
              aria-current={selected ? 'page' : undefined}
              className={style}>
              <Icon size={24} />
              <span>{label}</span>
            </Link>
          ) : (
            <div key={href} aria-disabled="true"
              title="Disponible prochainement"
              className={style + ' opacity-60'}>
              <Icon size={24} />
              <span>{label}</span>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

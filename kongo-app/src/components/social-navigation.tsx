'use client';
import NotificationBell from '@/components/notification-bell';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { usePathname } from 'next/navigation';
import {
  House, Users, MessagesSquare, Handshake,
  CirclePlus, MessageCircle
} from 'lucide-react';

const items = [
  { label: 'Accueil', href: '/espace-membre', icon: House, ready: true },
  { label: 'Réseau', href: '/reseau', icon: Users, ready: true },
  { label: 'Forums', href: '/forums', icon: MessagesSquare, ready: true },
  { label: 'Investisseurs', href: '/investisseurs', icon: Handshake, ready: true },
  { label: 'Publier', href: '/publier', icon: CirclePlus, ready: true },
  { label: 'Messages', href: '/messages', icon: MessageCircle, ready: true },
];

export default function SocialNavigation() {
  const pathname = usePathname();
  const [adminRole, setAdminRole] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    async function checkRole() {
      const supabase = createClient();
      const { data: { user }, error } = await supabase.auth.getUser();

      if (error || !user) return;

      const { data } = await supabase
        .from('account_roles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle();

      if (alive) setAdminRole(data?.role || null);
    }

    void checkRole();

    return () => { alive = false; };
  }, []);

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

      <div className="mx-auto flex max-w-5xl justify-center gap-4 border-t border-white/10 p-3">
        <Link href="/protect"
          className="rounded-xl bg-[#071426] px-4 py-2 text-sm font-bold text-[#e5bb64]">
          KONGO PROTECT
        </Link>
        <Link href="/partage"
          className="rounded-xl bg-[#071426] px-4 py-2 text-sm font-bold text-[#e5bb64]">
          KONGO PARTAGE
        </Link>
      </div>

      <div className="flex flex-wrap justify-center gap-4 border-t border-white/10 p-3">
        <Link href="/descente" className="font-bold text-[#e5bb64]">
          KONGO DESCENTE
        </Link>
        <Link href="/premium" className="font-bold text-[#e5bb64]">
          KONGO PREMIUM
        </Link>
      </div>

      {(adminRole === 'admin' || adminRole === 'principal_admin') && (
        <div className="flex flex-wrap justify-center gap-3 border-t border-white/10 p-3">
          <Link href="/administration"
            className="rounded-xl bg-[#e5bb64] px-4 py-2 font-bold text-[#071426]">
            Administration
          </Link>

          {adminRole === 'principal_admin' && (
            <Link href="/administration/roles"
              className="rounded-xl bg-[#e5bb64] px-4 py-2 font-bold text-[#071426]">
              Gérer les administrateurs
            </Link>
          )}
        </div>
      )}

      {adminRole === 'principal_admin' && (
        <Link href="/administration/moderateurs"
          className="block p-3 text-center font-bold text-[#e5bb64]">
          Gérer les modérateurs
        </Link>
      )}
      {adminRole === 'moderator' && (
        <Link href="/moderation"
          className="block p-3 text-center font-bold text-[#e5bb64]">
          Modération nationale
        </Link>
      )}

      <Link href="/projets"
        className="block p-3 text-center font-bold text-[#e5bb64]">
        Projets et opportunités
      </Link>

      <Link href="/suivi"
        className="block p-3 text-center font-bold text-[#e5bb64]">
        Suivi Premium des projets
      </Link>

      <Link href="/paiements"
        className="block p-3 text-center font-bold text-[#e5bb64]">
        Paiements et abonnements
      </Link>
      <div className="mx-auto max-w-5xl px-4 py-2">
        <Link href="/certification"
          className="text-sm font-bold text-[#e5bb64]">
          KONGO CERTIFICATION
        </Link>
      </div>
      <div className="mx-auto max-w-5xl px-4 py-2">
        <Link href="/coffre-fort"
          className="font-bold text-[#e5bb64]">
          KONGO COFFRE-FORT
        </Link>
      </div>
    <div className="mx-auto max-w-5xl p-3"><NotificationBell/></div>
      <div className="mx-auto max-w-5xl px-4 py-2">
        <Link href="/installer"
          className="font-bold text-[#e5bb64]">
          Installer KONGO CONNECT
        </Link>
      </div>
    </nav>
  );
}

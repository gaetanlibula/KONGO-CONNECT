'use client';

import { useEffect,useState } from 'react';
import { Smartphone,Download,Share,CheckCircle } from 'lucide-react';
import Link from 'next/link';

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
  }>;
};

export default function MobileInstall() {

  const [event,setEvent] = useState<InstallEvent|null>(null);
  const [installed,setInstalled] = useState(false);
  const [message,setMessage] = useState('');

  useEffect(() => {

    const detect = () => {
      const iosNavigator = navigator as Navigator & {
        standalone?:boolean;
      };

      setInstalled(
        window.matchMedia('(display-mode: standalone)').matches
        || iosNavigator.standalone === true
      );
    };

    const handle = (e:Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };

    const complete = () => {
      setInstalled(true);
      setEvent(null);
    };

    detect();

    window.addEventListener('beforeinstallprompt',handle);
    window.addEventListener('appinstalled',complete);

    return () => {
      window.removeEventListener('beforeinstallprompt',handle);
      window.removeEventListener('appinstalled',complete);
    };

  },[]);

  async function install() {

    if (!event) return;

    try {
      await event.prompt();

      const result = await event.userChoice;

      setMessage(
        result.outcome === 'accepted'
          ? 'Installation demandée.'
          : 'Installation annulée.'
      );

      setEvent(null);

    } catch {
      setMessage('Utilisez le menu de votre navigateur.');
    }
  }

  return (

    <div className="space-y-5">

      <section className="space-y-4 rounded-2xl bg-[#10243c] p-6 text-center">

        <img
          src="/icons/kongo-192.png"
          alt="KONGO CONNECT"
          width={100}
          height={100}
          className="mx-auto rounded-2xl"
        />

        <h1 className="text-2xl font-bold text-[#e5bb64]">
          KONGO CONNECT MOBILE
        </h1>

        <p className="text-slate-300">
          Votre réseau professionnel directement sur votre téléphone.
        </p>

        {installed ? (

          <p className="flex items-center justify-center gap-2 text-green-400">
            <CheckCircle/> Application installée
          </p>

        ) : event && (

          <button
            onClick={install}
            className="mx-auto flex items-center gap-2 rounded-xl bg-[#e5bb64] p-4 font-bold text-[#071426]">

            <Download size={22}/>
            Installer KONGO CONNECT

          </button>

        )}

        {message && <p role="status">{message}</p>}

      </section>

      <section className="space-y-3 rounded-2xl bg-[#10243c] p-5">

        <h2 className="flex items-center gap-2 font-bold text-[#e5bb64]">
          <Smartphone/> Installation sur Android
        </h2>

        <ol className="list-decimal space-y-2 pl-5">
          <li>Ouvrez KONGO CONNECT dans Chrome.</li>
          <li>Ouvrez le menu des trois points.</li>
          <li>Choisissez Installer ou Ajouter à l'écran d'accueil.</li>
          <li>Confirmez l'installation.</li>
        </ol>

      </section>

      <section className="space-y-3 rounded-2xl bg-[#10243c] p-5">

        <h2 className="flex items-center gap-2 font-bold text-[#e5bb64]">
          <Share/> Installation sur iPhone
        </h2>

        <ol className="list-decimal space-y-2 pl-5">
          <li>Ouvrez KONGO CONNECT dans Safari.</li>
          <li>Appuyez sur le bouton Partager.</li>
          <li>Choisissez Sur l'écran d'accueil.</li>
          <li>Appuyez sur Ajouter.</li>
        </ol>

      </section>

      <p className="text-sm text-slate-400">
        Une connexion Internet est nécessaire pour accéder
        aux données et fonctionnalités de KONGO CONNECT.
      </p>

      <Link href="/connexion"
        className="block rounded-xl bg-[#e5bb64] p-4 text-center font-bold text-[#071426]">
        Accéder à mon compte
      </Link>

    </div>

  );
}

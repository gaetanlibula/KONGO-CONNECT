import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {

  return {
    id: '/',
    name: 'KONGO CONNECT',
    short_name: 'KONGO',
    description: 'Le réseau professionnel des entrepreneurs et investisseurs.',
    lang: 'fr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#071426',
    theme_color: '#071426',
    categories: ['business','social','productivity'],
    icons: [
      {
        src: '/icons/kongo-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: '/icons/kongo-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any'
      }
    ]
  };
}

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* SECURITE KONGO CONNECT */

  poweredByHeader: false,

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'Referrer-Policy',
            value: 'no-referrer'
          },
          {
            key: 'X-Permitted-Cross-Domain-Policies',
            value: 'none'
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self)'
          }
        ]
      }
    ];
  },

  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};


// Autoriser uniquement le Codespace courant en developpement.
if (process.env.NODE_ENV === 'development' && process.env.CODESPACE_NAME) {
  const host = `${process.env.CODESPACE_NAME}-3000.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev'}`;

  nextConfig.experimental = {
    ...nextConfig.experimental,
    serverActions: {
      ...nextConfig.experimental?.serverActions,
      allowedOrigins: [
        ...(nextConfig.experimental?.serverActions?.allowedOrigins || []),
        host
      ]
    }
  };
}

export default nextConfig;

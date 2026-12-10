import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const isProduction = process.env.NODE_ENV === "production";

/**
 * En-têtes de sécurité envoyés avec chaque page :
 * - le site ne peut pas être affiché dans un cadre d'un autre site (clickjacking) ;
 * - pas de plugins, pas de changement de l'URL de base, formulaires envoyés seulement vers le site ;
 * - le navigateur ne devine pas le type des fichiers ; l'adresse complète n'est pas transmise aux autres sites ;
 * - caméra et micro désactivés, géolocalisation réservée au site ;
 * - en production, HTTPS imposé pendant deux ans (HSTS).
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
  ...(isProduction ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

/**
 * Site et API derrière une seule adresse (tunnel Cloudflare, scripts/tunnel.mjs) : le site relaie
 * /api et /media vers l'API. Les cookies de session restent ainsi sur la même origine.
 */
const apiProxyTarget = process.env.API_PROXY_TARGET;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Dossier de build séparé pour la version du tunnel : le serveur de développement n'est pas touché.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  async rewrites() {
    if (!apiProxyTarget) return [];
    return [
      { source: "/api/v1/:path*", destination: `${apiProxyTarget}/api/v1/:path*` },
      { source: "/media/:path*", destination: `${apiProxyTarget}/media/:path*` },
    ];
  },
  // Masque la pastille « N » de Next.js en développement (les erreurs restent affichées).
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default createNextIntlPlugin("./i18n/request.ts")(nextConfig);

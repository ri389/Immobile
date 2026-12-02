import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Masque la pastille « N » de Next.js en développement (les erreurs restent affichées).
  devIndicators: false,
};

export default createNextIntlPlugin("./i18n/request.ts")(nextConfig);

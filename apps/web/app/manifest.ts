import type { MetadataRoute } from "next";

/** Manifeste PWA : icônes du logo final (La Colonne, Terre de barre). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Immobile",
    short_name: "Immobile",
    description: "Immobilier vérifié au Bénin",
    start_url: "/",
    display: "standalone",
    background_color: "#FFF8F1",
    theme_color: "#C9471D",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

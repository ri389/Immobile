"use client";

import type { MediaDto } from "@immobile/shared";
import Image, { type ImageLoaderProps } from "next/image";

/** Variante la plus petite qui couvre la largeur demandée par le navigateur (320, 800, 1600). */
function pick(urls: Record<string, string>, width: number) {
  const widths = Object.keys(urls)
    .map(Number)
    .sort((a, b) => a - b);
  const chosen = widths.find((w) => w >= width) ?? widths.at(-1)!;
  return urls[String(chosen)]!;
}

/**
 * Photo d'annonce : l'API fournit déjà des variantes WebP, choisies selon l'écran
 * (pas de second passage par l'optimiseur de Next.js). Sans photo : visuel neutre (M4).
 */
export function ListingImage({
  media,
  alt,
  sizes,
  priority = false,
}: {
  media: MediaDto | null | undefined;
  alt: string;
  sizes: string;
  priority?: boolean;
}) {
  const urls = media?.urls;
  if (!urls || Object.keys(urls).length === 0) {
    return <span className="listing-image-placeholder" role="img" aria-label={alt || undefined} />;
  }
  return (
    <Image
      loader={({ width }: ImageLoaderProps) => pick(urls, width)}
      // Référence = plus grande variante : le loader choisit ensuite selon l'écran. (Avec la variante
      // 800 px comme référence, le contrôle de Next en développement croyait la largeur ignorée.)
      src={pick(urls, Number.MAX_SAFE_INTEGER)}
      alt={alt}
      fill
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
    />
  );
}

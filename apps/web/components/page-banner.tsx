import Image from "next/image";
import type { ReactNode } from "react";

/** En-tête de page en photo : sur-titre et titre sur une image assombrie, pour qu'aucune page ne reste sans visuel. */
export function PageBanner({ image, kicker, title, children }: { image: string; kicker: string; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-banner">
      <Image className="page-banner-img" src={image} alt="" fill sizes="(max-width: 1280px) 100vw, 1200px" preload />
      <div className="page-banner-shade" aria-hidden="true" />
      <div className="page-banner-copy">
        <span className="kicker kicker-light">{kicker}</span>
        <h1 className="serif display">{title}</h1>
        {children}
      </div>
    </header>
  );
}

/** Photo d'illustration des états vides (aucun résultat, aucune annonce). */
export function EmptyPhoto({ image }: { image: string }) {
  return (
    <div className="empty-photo">
      <Image src={image} alt="" fill sizes="280px" />
    </div>
  );
}

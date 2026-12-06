"use client";

import type { ListingStatus } from "@immobile/shared";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/lib/session";
import { visitsApi } from "@/lib/visits-api";
import { CalendarIcon, EyeIcon, PencilIcon } from "./icons";

/** La personne connectée est-elle le vendeur de l'annonce ? null tant que la session n'est pas connue. */
function useIsOwner(sellerId: string): boolean | null {
  const session = useSession();
  if (session.status === "loading") return null;
  return session.status === "authenticated" && session.user.id === sellerId;
}

/**
 * Affiche `visitor` aux visiteurs et `owner` au vendeur de l'annonce. Tant que la session n'est pas
 * connue, un emplacement neutre : le vendeur ne voit jamais, même un instant, les actions des visiteurs.
 */
export function OwnerSwitch({ sellerId, owner, visitor, placeholder = null }: { sellerId: string; owner: ReactNode; visitor: ReactNode; placeholder?: ReactNode }) {
  const isOwner = useIsOwner(sellerId);
  if (isOwner === null) return <>{placeholder}</>;
  return <>{isOwner ? owner : visitor}</>;
}

/** Bandeau en haut de la fiche, pour le vendeur qui consulte sa propre annonce. */
export function OwnerBanner({ sellerId, listingId }: { sellerId: string; listingId: string }) {
  const t = useTranslations("ListingOwner");
  if (!useIsOwner(sellerId)) return null;
  return (
    <div className="owner-banner" role="status">
      <EyeIcon size={18} />
      <span>{t("banner")}</span>
      <Link className="btn btn-primary btn-sm" href={`/vendeur/annonces/${listingId}`}>
        <PencilIcon size={16} />
        {t("edit")}
      </Link>
    </div>
  );
}

/** Panneau du vendeur à la place du formulaire de visite : statut, vues, demandes en attente, actions. */
export function OwnerPanel({ listingId, status, statusLabel, viewCount }: { listingId: string; status: ListingStatus; statusLabel: string; viewCount: number }) {
  const t = useTranslations("ListingOwner");
  const [pending, setPending] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    void visitsApi.received().then((result) => {
      if (active) setPending(result.ok ? result.data.filter((visit) => visit.listing.id === listingId && visit.status === "requested").length : 0);
    });
    return () => {
      active = false;
    };
  }, [listingId]);

  return (
    <div className="owner-panel">
      <div className="owner-panel-head">
        <strong>{t("panelTitle")}</strong>
        <span className={`status-badge status-${status}`}>{statusLabel}</span>
      </div>
      <ul className="owner-stats">
        <li>
          <EyeIcon size={16} />
          {t("views", { count: viewCount })}
        </li>
        <li className={pending ? "is-alert" : undefined}>
          <CalendarIcon size={16} />
          {pending === null ? "…" : t("pending", { count: pending })}
        </li>
      </ul>
      <Link className="btn btn-primary btn-block" href={`/vendeur/annonces/${listingId}`}>
        <PencilIcon size={18} />
        {t("editListing")}
      </Link>
      <Link className="btn btn-outline btn-block" href={{ pathname: "/vendeur", hash: "visites" }}>
        <CalendarIcon size={18} />
        {t("seeVisits")}
        {!!pending && <span className="menu-count">{pending}</span>}
      </Link>
      <p className="owner-note">{t("note")}</p>
    </div>
  );
}

/** Barre fixe sur mobile : « Modifier l'annonce » pour le vendeur. */
export function OwnerMobileAction({ listingId }: { listingId: string }) {
  const t = useTranslations("ListingOwner");
  return (
    <Link className="btn btn-primary" href={`/vendeur/annonces/${listingId}`}>
      <PencilIcon size={18} />
      {t("editListing")}
    </Link>
  );
}

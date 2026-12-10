"use client";

import type { ListingCard as ListingCardData } from "@immobile/shared";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { favoritesApi, toggleFavorite } from "@/lib/favorites-api";
import { useSession } from "@/lib/session";
import { TrashIcon } from "./icons";
import { ListingCard } from "./listing-card";
import { EmptyPhoto } from "./page-banner";

/** Annonces enregistrées (M8), avec un bouton pour retirer chacune. */
export function MyFavorites({
  typeLabels,
}: {
  typeLabels: Record<string, string>;
}) {
  const t = useTranslations("Favorites");
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState<ListingCardData[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (session.status === "anonymous")
      router.replace({ pathname: "/connexion", query: { next: pathname } });
    if (session.status !== "authenticated") return;
    let active = true;
    void favoritesApi
      .list()
      .then((result) => active && setItems(result.ok ? result.data : []));
    return () => {
      active = false;
    };
  }, [session.status, router, pathname]);

  if (items === null) return <p className="seller-status">…</p>;
  if (items.length === 0) {
    return (
      <div className="empty-state motif-houses">
        <EmptyPhoto image="/photos/salon.jpg" />
        <p>{t("empty")}</p>
        <Link className="btn btn-primary" href="/recherche">
          {t("browse")}
        </Link>
      </div>
    );
  }

  async function remove(id: string) {
    setBusy(id);
    const ok = await toggleFavorite(id, false);
    setBusy(null);
    if (ok)
      setItems((current) => current?.filter((item) => item.id !== id) ?? null);
  }

  return (
    <>
      <p className="favorites-count">{t("count", { count: items.length })}</p>
      <div className="results-grid favorites-grid">
        {items.map((listing) => (
          <div className="favorite-item" key={listing.id}>
            <ListingCard
              listing={listing}
              typeLabel={typeLabels[listing.typeCode] ?? listing.typeCode}
            />
            <button
              type="button"
              className="favorite-remove"
              onClick={() => remove(listing.id)}
              disabled={busy === listing.id}
              aria-label={t("removeLabel", { title: listing.title })}
              data-tooltip={t("remove")}
            >
              <TrashIcon size={16} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

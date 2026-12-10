"use client";

import { DISPLAY_TIME_ZONE, formatPriceXof, type ListingStatus, type Locale, type SellerListing } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { sellerApi, type SellerAction, type SellerProfile } from "@/lib/seller-api";
import { ListingImage } from "../listing-image";
import { EmptyPhoto } from "../page-banner";
import { VisitInbox } from "../visits/visit-inbox";
import { SellerGate } from "./seller-gate";

/** Actions proposées selon le statut (cycle de vie de la section 7.5). */
const ACTIONS: Partial<Record<ListingStatus, SellerAction[]>> = {
  published: ["confirm", "under-offer", "close", "suspend", "archive"],
  under_offer: ["available", "close", "archive"],
  suspended: ["resume", "archive"],
  expired: ["confirm", "archive"],
  closed: ["archive"],
};
const EDITABLE: ListingStatus[] = ["draft", "refused", "pending", "published", "under_offer", "suspended", "expired"];
const RELISTABLE: ListingStatus[] = ["closed", "archived", "expired"];
const DELETABLE: ListingStatus[] = ["draft", "refused"];
/** Ordre d'affichage : ce qui demande une action d'abord. */
const ORDER: ListingStatus[] = ["refused", "draft", "pending", "expired", "published", "under_offer", "suspended", "closed", "archived"];

function Dashboard({ profile, reload }: { profile: SellerProfile; reload: () => void }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [listings, setListings] = useState<SellerListing[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    const result = await sellerApi.listings();
    setListings(result.ok ? result.data : []);
  }, []);

  useEffect(() => {
    let active = true;
    void sellerApi.listings().then((result) => active && setListings(result.ok ? result.data : []));
    return () => {
      active = false;
    };
  }, []);

  const date = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeZone: DISPLAY_TIME_ZONE }).format(new Date(iso)) : "";

  async function run(listing: SellerListing, action: SellerAction | "relist" | "delete") {
    setBusy(listing.id);
    setNotice(null);
    const result =
      action === "relist"
        ? await sellerApi.relist(listing.id)
        : action === "delete"
          ? await sellerApi.remove(listing.id)
          : await sellerApi.action(listing.id, action);
    setBusy(null);
    if (!result.ok) {
      const known = ["suspended_by_moderation", "active_listing_exists", "invalid_transition"];
      setNotice({ kind: "error", text: t(`errors.${known.includes(result.code ?? "") ? result.code : "generic"}` as "errors.generic") });
      return;
    }
    if (action === "relist" && result.data) {
      router.push(`/vendeur/annonces/${(result.data as SellerListing).id}`);
      return;
    }
    setNotice({ kind: "ok", text: t(`done.${action}`) });
    await load();
    reload();
  }

  const sorted = (listings ?? []).toSorted((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const verified = profile.verificationLevel >= 1;

  return (
    <>
      <VisitInbox />
      <div className="seller-summary">
        <div className="seller-stat">
          <span>{t("stats.active")}</span>
          <strong>
            {profile.activeListings} / {profile.maxActiveListings}
          </strong>
        </div>
        <div className="seller-stat">
          <span>{t("stats.verification")}</span>
          <strong className={verified ? "is-ok" : "is-warn"}>{t(`levels.${Math.min(profile.verificationLevel, 3)}` as "levels.0")}</strong>
        </div>
        <Link className="btn btn-primary seller-new" href="/vendeur/annonces/nouvelle">
          {t("newListing")}
        </Link>
      </div>
      {!verified && <p className="notice notice-warning">{t("unverifiedCap", { count: profile.maxActiveListings })}</p>}
      {notice && (
        <p className={`form-status${notice.kind === "error" ? " form-status-error" : ""}`} role={notice.kind === "error" ? "alert" : "status"}>
          {notice.text}
        </p>
      )}

      {listings === null ? (
        <p className="seller-status">{t("loading")}</p>
      ) : sorted.length === 0 ? (
        <div className="empty-state motif-houses">
          <EmptyPhoto image="/photos/maison-jardin.jpg" />
          <h2>{t("empty.title")}</h2>
          <p>{t("empty.text")}</p>
          <Link className="btn btn-primary" href="/vendeur/annonces/nouvelle">
            {t("newListing")}
          </Link>
        </div>
      ) : (
        <ul className="seller-listings">
          {sorted.map((listing) => {
            const cover = listing.media.find((media) => media.kind === "photo") ?? null;
            const actions = ACTIONS[listing.status] ?? [];
            const disabled = busy !== null;
            return (
              <li key={listing.id} className="seller-listing" data-status={listing.status}>
                <div className="seller-listing-photo">
                  <ListingImage media={cover} alt="" sizes="160px" />
                </div>
                <div className="seller-listing-body">
                  <div className="seller-listing-head">
                    <span className={`status-badge status-${listing.status}`}>{t(`status.${listing.status}`)}</span>
                    {listing.priceXof > 0 && <strong>{formatPriceXof(listing.priceXof, locale)}</strong>}
                  </div>
                  <h3>{listing.title.trim() || t("untitled")}</h3>
                  <p className="seller-listing-meta">
                    {listing.status === "published" && listing.expiresAt && t("expiresOn", { date: date(listing.expiresAt) })}
                    {listing.status === "draft" && listing.missing.length > 0 && t("missingCount", { count: listing.missing.length })}
                    {listing.status === "pending" && t("pendingHelp")}
                    {listing.viewCount > 0 && <> · {t("views", { count: listing.viewCount })}</>}
                  </p>
                  {listing.status === "refused" && listing.refusalReason && (
                    <p className="seller-refusal">
                      <strong>{t("refusalReason")}</strong> {listing.refusalReason}
                    </p>
                  )}
                  <div className="seller-listing-actions">
                    {EDITABLE.includes(listing.status) && (
                      <Link className="pill pill-outline" href={`/vendeur/annonces/${listing.id}`}>
                        {listing.status === "draft" || listing.status === "refused" ? t("actions.continue") : t("actions.edit")}
                      </Link>
                    )}
                    {["published", "under_offer"].includes(listing.status) && (
                      <Link className="pill pill-outline" href={`/annonce/${listing.slug}`}>
                        {t("actions.view")}
                      </Link>
                    )}
                    {actions.map((action) => (
                      <button key={action} type="button" className="pill pill-outline" disabled={disabled} onClick={() => run(listing, action)}>
                        {action === "close" ? t(listing.transaction === "rent" ? "actions.rented" : "actions.sold") : t(`actions.${action}`)}
                      </button>
                    ))}
                    {RELISTABLE.includes(listing.status) && (
                      <button type="button" className="pill pill-outline" disabled={disabled} onClick={() => run(listing, "relist")}>
                        {t("actions.relist")}
                      </button>
                    )}
                    {DELETABLE.includes(listing.status) && (
                      <button
                        type="button"
                        className="pill pill-outline pill-danger"
                        disabled={disabled}
                        onClick={() => window.confirm(t("confirmDelete")) && run(listing, "delete")}
                      >
                        {t("actions.delete")}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Tableau de bord vendeur (VEN-01) : plafond, vérification, annonces et actions. */
export function SellerDashboard() {
  return <SellerGate>{(profile, reload) => <Dashboard profile={profile} reload={reload} />}</SellerGate>;
}

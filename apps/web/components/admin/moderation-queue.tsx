"use client";

import { DISPLAY_TIME_ZONE, formatPriceXof, type Locale, type ModerationListing } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { moderationApi, QUEUE_STATUSES, type ModerationPage, type QueueStatus } from "@/lib/moderation-api";
import { fetchReference } from "@/lib/seller-api";
import { ArrowLeftIcon, ArrowRightIcon, PinIcon, WarningIcon } from "../icons";
import { ListingImage } from "../listing-image";
import { EmptyPhoto } from "../page-banner";
import { isKnownFlag, SERIOUS_FLAGS } from "./flags";

const PAGE_SIZE = 20;

/** File de modération (M15) : un onglet par statut, les plus anciennes d'abord. */
export function ModerationQueue() {
  const t = useTranslations("Admin");
  const tSeller = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("statut");
  const status: QueueStatus = QUEUE_STATUSES.includes(statusParam as QueueStatus) ? (statusParam as QueueStatus) : "pending";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  // Résultat rattaché à sa requête : tant qu'il ne correspond pas à la requête en cours, on affiche le chargement.
  const [loaded, setLoaded] = useState<{ key: string; data: ModerationPage | null }>({ key: "", data: null });
  const [counts, setCounts] = useState<Partial<Record<QueueStatus, number>>>({});
  const [typeLabels, setTypeLabels] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(0);

  const queryKey = `${status}|${page}|${version}`;
  useEffect(() => {
    let active = true;
    void moderationApi.queue(status, page, PAGE_SIZE).then((result) => {
      if (active) setLoaded({ key: `${status}|${page}|${version}`, data: result.ok ? result.data : null });
    });
    return () => {
      active = false;
    };
  }, [status, page, version]);
  const data = loaded.key === queryKey ? loaded.data : null;
  const failed = loaded.key === queryKey && loaded.data === null;

  // Compteurs des onglets : une petite requête par statut.
  useEffect(() => {
    let active = true;
    void Promise.all(QUEUE_STATUSES.map((name) => moderationApi.queue(name, 1, 1))).then((results) => {
      if (!active) return;
      setCounts(Object.fromEntries(results.map((result, index) => [QUEUE_STATUSES[index], result.ok ? result.data.total : undefined])));
    });
    void fetchReference().then(
      (reference) =>
        active && setTypeLabels(Object.fromEntries(reference.types.map((type) => [type.code, locale === "en" ? type.labelEn : type.labelFr]))),
    );
    return () => {
      active = false;
    };
  }, [locale, version]);

  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: DISPLAY_TIME_ZONE }).format(new Date(iso));
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="admin-queue">
      <nav className="admin-tabs" aria-label={t("title")}>
        {QUEUE_STATUSES.map((name) => (
          <Link
            key={name}
            href={{ pathname: "/admin", query: name === "pending" ? {} : { statut: name } }}
            className="admin-tab"
            aria-current={status === name ? "page" : undefined}
          >
            {t(`tabs.${name}`)}
            {counts[name] !== undefined && <span className={`admin-tab-count${name === "pending" && counts[name]! > 0 ? " is-alert" : ""}`}>{counts[name]}</span>}
          </Link>
        ))}
      </nav>

      {failed ? (
        <div className="seller-status" role="alert">
          <p>{t("error")}</p>
          <button type="button" className="btn btn-outline" onClick={() => setVersion((v) => v + 1)}>
            {t("retry")}
          </button>
        </div>
      ) : !data ? (
        <p className="seller-status">{t("loading")}</p>
      ) : data.items.length === 0 ? (
        <div className="empty-state">
          <EmptyPhoto image="/photos/terrasse-cocotiers.jpg" />
          <p>{t(`empty.${status}`)}</p>
        </div>
      ) : (
        <>
          <ul className="admin-list">
            {data.items.map((listing: ModerationListing) => {
              const serious = listing.flags.filter((flag) => SERIOUS_FLAGS.has(flag));
              const place = listing.zonePath.filter((zone) => zone.level !== "department").map((zone) => (locale === "en" ? zone.nameEn : zone.nameFr)).join(", ");
              return (
                <li key={listing.id} className="admin-row">
                  <div className="admin-row-photo">
                    <ListingImage media={listing.cover} alt="" sizes="180px" />
                    <span className="admin-row-count">{t("photos", { count: listing.photoCount })}</span>
                  </div>
                  <div className="admin-row-body">
                    <div className="admin-row-tags">
                      <span className="badge badge-dark">{tSeller(`transactions.${listing.transaction}`)}</span>
                      <span className="admin-row-type">{typeLabels[listing.typeCode] ?? listing.typeCode}</span>
                    </div>
                    <h2 className="admin-row-title">{listing.title || tSeller("untitled")}</h2>
                    <p className="admin-row-meta">
                      <PinIcon size={15} />
                      {place}
                    </p>
                    <p className="admin-row-meta">
                      <strong>{listing.seller.businessName ?? listing.seller.displayName}</strong> · {tSeller(`sellerTypes.${listing.seller.sellerType}`)} ·{" "}
                      {t(`sellerLevel.${listing.seller.verificationLevel}` as "sellerLevel.0")}
                    </p>
                    <div className="admin-row-flags">
                      {listing.flags.length === 0 ? (
                        <span className="flag-chip is-none">{t("noFlags")}</span>
                      ) : (
                        listing.flags.map((flag) => (
                          <span key={flag} className={`flag-chip${SERIOUS_FLAGS.has(flag) ? " is-serious" : ""}`}>
                            {SERIOUS_FLAGS.has(flag) && <WarningIcon size={13} />}
                            {isKnownFlag(flag) ? t(`flags.${flag}`) : flag}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="admin-row-side">
                    <strong className="admin-row-price">{formatPriceXof(listing.priceXof, locale)}</strong>
                    <span className="admin-row-date">{t("updated", { date: date(listing.updatedAt) })}</span>
                    <Link className={`btn ${serious.length > 0 || status === "pending" ? "btn-primary" : "btn-outline"}`} href={`/admin/annonces/${listing.id}`}>
                      {t("review")}
                      <ArrowRightIcon size={18} />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
          {pageCount > 1 && (
            <nav className="pagination" aria-label={t("page", { page, count: pageCount })}>
              {page > 1 ? (
                <Link className="pill pill-outline" href={{ pathname: "/admin", query: { ...(status === "pending" ? {} : { statut: status }), page: String(page - 1) } }}>
                  <ArrowLeftIcon size={16} />
                  {t("previous")}
                </Link>
              ) : (
                <span />
              )}
              <span className="pagination-status">{t("page", { page, count: pageCount })}</span>
              {page < pageCount ? (
                <Link className="pill pill-outline" href={{ pathname: "/admin", query: { ...(status === "pending" ? {} : { statut: status }), page: String(page + 1) } }}>
                  {t("next")}
                  <ArrowRightIcon size={16} />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}

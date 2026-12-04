"use client";

import { DISPLAY_TIME_ZONE, formatPriceXof, type Locale, type ModerationListing } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { moderationApi, QUEUE_STATUSES, type QueueStatus } from "@/lib/moderation-api";
import { useSession } from "@/lib/session";
import { ArrowRightIcon, WarningIcon } from "../icons";
import { ListingImage } from "../listing-image";
import { DecisionsChart } from "./decisions-chart";
import { SERIOUS_FLAGS } from "./flags";

const PRIORITY_COUNT = 5;

/** Tableau de bord du back-office : volumes par statut et annonces à traiter en priorité. */
export function AdminDashboard() {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const session = useSession();
  const [counts, setCounts] = useState<Partial<Record<QueueStatus, number>>>({});
  const [priority, setPriority] = useState<ModerationListing[] | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all(QUEUE_STATUSES.map((status) => moderationApi.queue(status, 1, status === "pending" ? PRIORITY_COUNT : 1))).then((results) => {
      if (!active) return;
      setCounts(Object.fromEntries(results.map((result, index) => [QUEUE_STATUSES[index], result.ok ? result.data.total : undefined])));
      const pending = results[0];
      setPriority(pending?.ok ? pending.data.items : []);
    });
    return () => {
      active = false;
    };
  }, []);

  const name = session.status === "authenticated" ? session.user.displayName : "";
  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: DISPLAY_TIME_ZONE }).format(new Date(iso));

  return (
    <div className="admin-dashboard">
      <section className="admin-welcome">
        <Image className="admin-welcome-img" src="/photos/vue-aerienne.jpg" alt="" fill sizes="(max-width: 900px) 100vw, 900px" preload />
        <div className="admin-welcome-shade" aria-hidden="true" />
        <div className="admin-welcome-copy">
          <span className="kicker kicker-light">{t("dashboard.title")}</span>
          <h1 className="serif">{t("dashboard.hello", { name })}</h1>
          <p>{t("dashboard.intro")}</p>
        </div>
        <Link className="btn btn-primary admin-welcome-cta" href="/admin/annonces">
          {t("dashboard.queueCta")}
          <ArrowRightIcon size={18} />
        </Link>
      </section>

      <ul className="admin-stats">
        {QUEUE_STATUSES.map((status) => (
          <li key={status}>
            <Link href={{ pathname: "/admin/annonces", query: status === "pending" ? {} : { statut: status } }} className={`admin-stat${status === "pending" && (counts.pending ?? 0) > 0 ? " is-alert" : ""}`}>
              <span className="admin-stat-label">{t(`dashboard.stats.${status}`)}</span>
              <strong className="admin-stat-value">{counts[status] ?? "—"}</strong>
              <span className="admin-stat-hint">{t(`dashboard.statsHint.${status}`)}</span>
            </Link>
          </li>
        ))}
      </ul>

      <DecisionsChart />

      <section className="admin-panel">
        <header className="admin-panel-head">
          <div>
            <h2>{t("dashboard.priorityTitle")}</h2>
            <p>{t("dashboard.priorityHint")}</p>
          </div>
          <Link className="link-button" href="/admin/annonces">
            {t("dashboard.seeAll")}
          </Link>
        </header>
        {priority === null ? (
          <p className="seller-status">{t("loading")}</p>
        ) : priority.length === 0 ? (
          <p className="admin-panel-empty">{t("dashboard.emptyQueue")}</p>
        ) : (
          <ul className="admin-priority">
            {priority.map((listing) => {
              const serious = listing.flags.filter((flag) => SERIOUS_FLAGS.has(flag)).length;
              return (
                <li key={listing.id}>
                  <Link href={`/admin/annonces/${listing.id}`} className="admin-priority-row">
                    <span className="admin-priority-photo">
                      <ListingImage media={listing.cover} alt="" sizes="72px" />
                    </span>
                    <span className="admin-priority-text">
                      <strong>{listing.title}</strong>
                      <span>
                        {formatPriceXof(listing.priceXof, locale)} · {t("dashboard.waiting", { date: date(listing.updatedAt) })}
                      </span>
                    </span>
                    {serious > 0 && (
                      <span className="flag-chip is-serious">
                        <WarningIcon size={13} />
                        {t("flagsCount", { count: serious })}
                      </span>
                    )}
                    <ArrowRightIcon size={18} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

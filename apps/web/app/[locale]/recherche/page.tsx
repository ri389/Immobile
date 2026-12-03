import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { AccountLinks } from "@/components/account-links";
import { Brand } from "@/components/brand";
import { FilterBar, SortSelect } from "@/components/filter-bar";
import { ArrowLeftIcon, ArrowRightIcon, WarningIcon } from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ListingCard } from "@/components/listing-card";
import { EmptyPhoto } from "@/components/page-banner";
import { ResultsLayout } from "@/components/results-layout";
import { SearchForm } from "@/components/search-form";
import { SearchMap } from "@/components/search-map";
import { Link } from "@/i18n/navigation";
import { getReference, searchListings } from "@/lib/catalog";
import { parseSearchParams, toQuery } from "@/lib/search";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/recherche">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("searchTitle"), alternates: alternatesFor(locale, "/recherche") };
}

export default async function SearchPage({ params, searchParams }: PageProps<"/[locale]/recherche">) {
  const [{ locale: rawLocale }, rawQuery] = await Promise.all([params, searchParams]);
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const parsed = parseSearchParams(rawQuery);
  const [t, reference, result] = await Promise.all([
    getTranslations("Search"),
    getReference(locale),
    searchListings(parsed.query),
  ]);

  const items = result.ok ? result.data.items : [];
  const total = result.ok ? result.data.total : 0;
  const page = parsed.criteria.page;
  const pageCount = result.ok ? Math.max(1, Math.ceil(total / result.data.pageSize)) : 1;
  // La carte reçoit les filtres sans pagination, tri ni rectangle : elle montre aussi les alentours.
  const mapFilters = Object.fromEntries(
    Object.entries(parsed.query).filter(([key]) => !["page", "sort", "bbox"].includes(key)),
  );

  const list = (
    <main className="results-main">
      <div className="results-heading">
        <div>
          <span className="results-kicker">{t("resultsKicker")}</span>
          <h1>
            {t("resultsTitle", {
              count: total,
              transaction: parsed.criteria.transaction ?? "any",
              zone: parsed.criteria.zone || "all",
            })}
          </h1>
        </div>
        <Suspense>
          <SortSelect />
        </Suspense>
      </div>

      <p className="notice notice-warning">
        <WarningIcon />
        <span>{t("safety")}</span>
      </p>
      {!parsed.ok && (
        <p className="notice notice-warning" role="alert">
          <WarningIcon />
          <span>{t("invalidCriteria", { details: parsed.errors.join(" ") })}</span>
        </p>
      )}
      {!result.ok && (
        <p className="notice notice-warning" role="alert">
          <WarningIcon />
          <span>{t("unavailable")}</span>
        </p>
      )}

      {items.length > 0 ? (
        <>
          <div className="results-grid">
            {items.map((listing, index) => (
              <ListingCard key={listing.id} listing={listing} typeLabel={reference.typeLabel(listing.typeCode)} priority={index < 2} />
            ))}
          </div>
          {pageCount > 1 && (
            <nav className="pagination" aria-label={t("pagination")}>
              {page > 1 ? (
                <Link className="pill pill-outline" href={{ pathname: "/recherche", query: toQuery(rawQuery, { page: String(page - 1) }) }}>
                  <ArrowLeftIcon size={16} />
                  {t("previous")}
                </Link>
              ) : (
                <span />
              )}
              <span className="pagination-status">{t("pageOf", { page, count: pageCount })}</span>
              {page < pageCount ? (
                <Link className="pill pill-outline" href={{ pathname: "/recherche", query: toQuery(rawQuery, { page: String(page + 1) }) }}>
                  {t("next")}
                  <ArrowRightIcon size={16} />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      ) : (
        result.ok && (
          <div className="empty-state">
            <EmptyPhoto image="/photos/piscine-palmiers.jpg" />
            <h2>{t("emptyTitle")}</h2>
            <p>{t("emptyText")}</p>
            <Link className="btn btn-outline" href="/recherche">
              {t("clearFilters")}
            </Link>
          </div>
        )
      )}
    </main>
  );

  return (
    <div className="search-page">
      <header className="search-header">
        <div className="search-header-top">
          <Brand />
          <Suspense>
            <SearchForm
              initial={{
                zone: parsed.criteria.zone,
                transaction: parsed.criteria.transaction,
                maxPrice: parsed.criteria.maxPrice,
              }}
            />
          </Suspense>
          <div className="header-actions">
            <Suspense>
              <LanguageSwitcher className="pill pill-outline hide-sm" />
            </Suspense>
            <AccountLinks variant="header" />
          </div>
        </div>
        <Suspense>
          <FilterBar types={reference.types.map(({ code, label }) => ({ code, label }))} />
        </Suspense>
      </header>

      <ResultsLayout
        list={list}
        map={
          <Suspense>
            <SearchMap key={new URLSearchParams(mapFilters).toString()} filters={mapFilters} />
          </Suspense>
        }
      />
    </div>
  );
}

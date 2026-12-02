import { formatPriceXof, type ListingCard as ListingCardData, type Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { AccountLinks } from "@/components/account-links";
import { Brand } from "@/components/brand";
import { FilterBar, SortSelect } from "@/components/filter-bar";
import { ArrowLeftIcon, ArrowRightIcon, SearchIcon, WarningIcon } from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ListingCard } from "@/components/listing-card";
import { ResultsLayout } from "@/components/results-layout";
import { ResultsMap, type MapItem } from "@/components/results-map";
import { SearchForm } from "@/components/search-form";
import { Link } from "@/i18n/navigation";
import { getReference, placeLabel, searchListings } from "@/lib/catalog";
import { parseSearchParams, toQuery } from "@/lib/search";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/recherche">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("searchTitle"), alternates: alternatesFor(locale, "/recherche") };
}

/** Prix court affiché sur les épingles de la carte : « 350 k », « 185 M ». */
function shortPrice(amount: number, locale: Locale) {
  const nf = new Intl.NumberFormat(locale === "en" ? "en-US" : "fr-FR", { maximumFractionDigits: 1 });
  if (amount >= 1_000_000) return `${nf.format(amount / 1_000_000)} M`;
  return `${nf.format(Math.round(amount / 1000))} k`;
}

/**
 * Position des épingles sur la carte stylisée, en pourcentage du rectangle qui contient
 * les résultats (positions publiques floutées). Remplacé par la carte MapLibre ensuite.
 */
function mapPositions(items: ListingCardData[]) {
  const lats = items.map((item) => item.area.center.lat);
  const lngs = items.map((item) => item.area.center.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const scale = (value: number, min: number, max: number) => (max - min < 1e-6 ? 50 : ((value - min) / (max - min)) * 76 + 12);
  return new Map(
    items.map((item) => [
      item.id,
      { x: scale(item.area.center.lng, minLng, maxLng), y: 100 - scale(item.area.center.lat, minLat, maxLat) },
    ]),
  );
}

export default async function SearchPage({ params, searchParams }: PageProps<"/[locale]/recherche">) {
  const [{ locale: rawLocale }, rawQuery] = await Promise.all([params, searchParams]);
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const parsed = parseSearchParams(rawQuery);
  const [t, tListing, reference, result] = await Promise.all([
    getTranslations("Search"),
    getTranslations("Listing"),
    getReference(locale),
    searchListings(parsed.query),
  ]);

  const items = result.ok ? result.data.items : [];
  const total = result.ok ? result.data.total : 0;
  const page = parsed.criteria.page;
  const pageCount = result.ok ? Math.max(1, Math.ceil(total / result.data.pageSize)) : 1;
  const positions = mapPositions(items);
  const mapItems: MapItem[] = items.map((listing) => ({
    slug: listing.slug,
    title: listing.title,
    place: placeLabel(listing.zonePath, locale),
    price: formatPriceXof(listing.priceXof, locale),
    shortPrice: shortPrice(listing.priceXof, locale),
    unit: listing.transaction === "rent" ? (listing.rentPeriod === "year" ? tListing("perYear") : tListing("perMonth")) : "",
    photo: listing.cover?.urls?.["320"] ?? null,
    ...positions.get(listing.id)!,
  }));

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
            <span className="empty-icon">
              <SearchIcon size={24} />
            </span>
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

      <ResultsLayout list={list} map={<ResultsMap key={mapItems.map((i) => i.slug).join()} items={mapItems} />} />
    </div>
  );
}

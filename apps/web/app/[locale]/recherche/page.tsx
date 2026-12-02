import { formatPriceXof, type Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { FilterBar, SortSelect } from "@/components/filter-bar";
import { SearchIcon, WarningIcon } from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ListingCard } from "@/components/listing-card";
import { ResultsLayout } from "@/components/results-layout";
import { ResultsMap, type MapItem } from "@/components/results-map";
import { SearchForm } from "@/components/search-form";
import { Link } from "@/i18n/navigation";
import { demoListings, photoUrl } from "@/lib/demo-listings";
import { filterDemoListings, parseSearchParams } from "@/lib/search";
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

export default async function SearchPage({ params, searchParams }: PageProps<"/[locale]/recherche">) {
  const [{ locale: rawLocale }, query] = await Promise.all([params, searchParams]);
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const [t, tHeader, tListing] = await Promise.all([
    getTranslations("Search"),
    getTranslations("Header"),
    getTranslations("Listing"),
  ]);

  const parsed = parseSearchParams(query);
  const results = filterDemoListings(demoListings, parsed.criteria, { verifiedOnly: parsed.verifiedOnly });
  const mapItems: MapItem[] = results.map((listing) => ({
    slug: listing.slug,
    title: listing.title[locale],
    place: `${listing.property.district}, ${listing.property.zone}`,
    price: formatPriceXof(listing.priceXof, locale),
    shortPrice: shortPrice(listing.priceXof, locale),
    unit: listing.transaction === "rent" ? tListing("perMonth") : "",
    photo: photoUrl(listing.property.photos[0]),
    x: listing.property.mapPosition.x,
    y: listing.property.mapPosition.y,
  }));

  const list = (
    <main className="results-main">
      <div className="results-heading">
        <div>
          <span className="results-kicker">{t("resultsKicker")}</span>
          <h1>
            {t("resultsTitle", {
              count: results.length,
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

      {results.length > 0 ? (
        <div className="results-grid">
          {results.map((listing, index) => (
            <ListingCard key={listing.slug} listing={listing} priority={index < 2} />
          ))}
        </div>
      ) : (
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
      )}
      <p className="fine-print center">{t("demoNotice")}</p>
    </main>
  );

  return (
    <div className="search-page">
      <header className="search-header">
        <div className="search-header-top">
          <Brand />
          <Suspense>
            <SearchForm initial={parsed.criteria} />
          </Suspense>
          <div className="header-actions">
            <Suspense>
              <LanguageSwitcher className="pill pill-outline hide-sm" />
            </Suspense>
            <Link className="pill pill-outline" href="/connexion">
              {tHeader("login")}
            </Link>
          </div>
        </div>
        <Suspense>
          <FilterBar />
        </Suspense>
      </header>

      <ResultsLayout list={list} map={<ResultsMap key={mapItems.map((i) => i.slug).join()} items={mapItems} />} />
    </div>
  );
}

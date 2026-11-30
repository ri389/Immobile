import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListingCard } from "@/components/listing-card";
import { SearchForm } from "@/components/search-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { demoListings } from "@/lib/demo-listings";
import { filterDemoListings, parseSearchParams } from "@/lib/search";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/recherche">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("searchTitle"), alternates: alternatesFor(locale, "/recherche") };
}

export default async function SearchPage({ params, searchParams }: PageProps<"/[locale]/recherche">) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale as Locale);
  const t = await getTranslations("Search");

  const parsed = parseSearchParams(query);
  const results = filterDemoListings(demoListings, parsed.criteria);

  return (
    <main>
      <SiteHeader />
      <section className="search-page-hero">
        <p className="section-kicker">{t("kicker")}</p>
        <h1>{t("title")}</h1>
        <p>{t("subtitle")}</p>
        <div className="search-page-form">
          <SearchForm initial={parsed.criteria} />
        </div>
      </section>
      <section className="results-section">
        <div className="results-heading">
          <div>
            <p className="section-kicker">{t("resultsKicker")}</p>
            <h2>{t("resultsCount", { count: results.length })}</h2>
          </div>
          <span className="results-sort">{t("sortedByRelevance")}</span>
        </div>
        {!parsed.ok && (
          <p className="demo-notice" role="alert">
            <span aria-hidden="true">!</span>
            {t("invalidCriteria", { details: parsed.errors.join(" ") })}
          </p>
        )}
        <p className="demo-notice">
          <span aria-hidden="true">i</span>
          {t("demoNotice")}
        </p>
        {results.length > 0 ? (
          <div className="listing-grid results-grid">
            {results.map((listing) => (
              <ListingCard key={listing.slug} listing={listing} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">⌕</span>
            <h3>{t("emptyTitle")}</h3>
            <p>{t("emptyText")}</p>
          </div>
        )}
      </section>
      <SiteFooter variant="compact" />
    </main>
  );
}

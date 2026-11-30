import { formatPriceXof, LOCALES, type Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ListingScene } from "@/components/listing-scene";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { demoListings, findDemoListing } from "@/lib/demo-listings";
import { alternatesFor } from "@/lib/site";

export function generateStaticParams() {
  return LOCALES.flatMap((locale) => demoListings.map(({ slug }) => ({ locale, slug })));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/annonce/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Metadata" });
  const listing = findDemoListing(slug);
  return {
    title: listing?.title[locale as Locale] ?? t("listingFallbackTitle"),
    alternates: alternatesFor(locale as Locale, `/annonce/${slug}`),
  };
}

export default async function ListingPage({ params }: PageProps<"/[locale]/annonce/[slug]">) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const listing = findDemoListing(slug);
  if (!listing) notFound();

  const [t, tListing, tTypes] = await Promise.all([
    getTranslations("ListingPage"),
    getTranslations("Listing"),
    getTranslations("PropertyTypes"),
  ]);
  const { property } = listing;
  const transaction = listing.transaction === "rent" ? tListing("forRent") : tListing("forSale");

  return (
    <main>
      <SiteHeader />
      <section className="detail-section">
        <Link className="back-link" href="/recherche">
          {t("back")}
        </Link>
        <ListingScene scene={property.scene} className="detail-scene" />
        <div className="detail-layout">
          <div className="detail-main">
            <div className="listing-meta-row">
              <span className="transaction-label">{transaction}</span>
              {listing.sellerVerified && (
                <span className="verified-label">
                  <span aria-hidden="true">✓</span> {tListing("sellerChecked")}
                </span>
              )}
            </div>
            <h1>{listing.title[locale]}</h1>
            <p className="detail-location">
              <span className="pin-icon" aria-hidden="true" />
              {property.district}, {property.zone}
            </p>
            <div className="detail-specs">
              <span>{tTypes(property.typeCode)}</span>
              <span>{property.surfaceM2} m²</span>
              {property.bedrooms > 0 && <span>{tListing("bedrooms", { count: property.bedrooms })}</span>}
              {property.bathrooms > 0 && <span>{tListing("bathrooms", { count: property.bathrooms })}</span>}
            </div>
            <section className="detail-copy">
              <h2>{t("about")}</h2>
              <p>{t("aboutText")}</p>
            </section>
            <div className="detail-safety">
              <span>!</span>
              <p>{t("safety")}</p>
            </div>
          </div>
          <aside className="detail-price-card">
            <p>{transaction}</p>
            <strong>
              {formatPriceXof(listing.priceXof, locale)}
              {listing.transaction === "rent" && <small>{tListing("perMonth")}</small>}
            </strong>
            <div className="contact-disabled-note">{t("contactPending")}</div>
            <button type="button" disabled>
              {t("contactSeller")}
            </button>
            <span>{t("demoOffer")}</span>
          </aside>
        </div>
      </section>
      <SiteFooter variant="compact" />
    </main>
  );
}

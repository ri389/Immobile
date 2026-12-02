import { formatPriceXof, LOCALES, type Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { CalendarIcon, CheckIcon, HeartIcon, LockIcon, PinIcon, ShareIcon, WarningIcon } from "@/components/icons";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VerifiedBadge } from "@/components/verified-badge";
import { VisitRequest } from "@/components/visit-request";
import { Link } from "@/i18n/navigation";
import { demoListings, findDemoListing, initials, photoUrl } from "@/lib/demo-listings";
import { alternatesFor } from "@/lib/site";

/** Nombre de photos annoncé tant que la galerie complète (M6) n'existe pas. */
const PHOTO_COUNT = 12;

export function generateStaticParams() {
  return LOCALES.flatMap((locale) => demoListings.map(({ slug }) => ({ locale, slug })));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/annonce/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "Metadata" });
  const listing = findDemoListing(slug);
  return {
    title: listing?.title[locale as Locale] ?? t("listingFallbackTitle"),
    description: listing?.description[locale as Locale],
    alternates: alternatesFor(locale as Locale, `/annonce/${slug}`),
  };
}

export default async function ListingPage({ params }: PageProps<"/[locale]/annonce/[slug]">) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const listing = findDemoListing(slug);
  if (!listing) notFound();

  const [t, tListing, tTypes, tAmenities] = await Promise.all([
    getTranslations("ListingPage"),
    getTranslations("Listing"),
    getTranslations("PropertyTypes"),
    getTranslations("Amenities"),
  ]);
  const { property } = listing;
  const isRent = listing.transaction === "rent";
  const price = formatPriceXof(listing.priceXof, locale);
  const [cover, ...gallery] = property.photos;

  const facts = [
    ...(property.bedrooms > 0 ? [{ label: t("facts.bedrooms"), value: String(property.bedrooms) }] : []),
    ...(property.bathrooms > 0 ? [{ label: t("facts.bathrooms"), value: String(property.bathrooms) }] : []),
    { label: t("facts.surface"), value: `${property.surfaceM2} m²` },
    { label: t("facts.type"), value: tTypes(property.typeCode) },
  ];
  const checks = [
    { title: t("check1Title"), text: t("check1Text") },
    { title: t("check2Title"), text: t("check2Text") },
    { title: t("check3Title"), text: t("check3Text") },
  ];

  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap listing-main">
        <div className="listing-topbar">
          <nav aria-label={t("breadcrumb")} className="breadcrumb">
            <Link href="/recherche">{t("back")}</Link>
            <span aria-hidden="true">·</span>
            <span>{property.zone}</span>
            <span aria-hidden="true">›</span>
            <span>{property.district}</span>
            <span aria-hidden="true">›</span>
            <span className="current">{tTypes(property.typeCode)}</span>
          </nav>
          <div className="listing-actions">
            <button type="button" className="pill pill-outline">
              <ShareIcon size={16} />
              <span className="hide-sm">{tListing("share")}</span>
            </button>
            <button type="button" className="pill pill-outline">
              <HeartIcon size={16} />
              <span className="hide-sm">{tListing("save")}</span>
            </button>
          </div>
        </div>

        <div className="gallery">
          <div className="gallery-cover">
            <Image
              src={photoUrl(cover)}
              alt={listing.title[locale]}
              fill
              sizes="(max-width: 760px) 100vw, 50vw"
              preload
            />
            <span className="gallery-count show-sm">1 / {PHOTO_COUNT}</span>
          </div>
          {gallery.map((photo, index) => (
            <div className="gallery-thumb hide-sm" key={`${photo}-${index}`}>
              <Image src={photoUrl(photo)} alt="" fill sizes="25vw" />
              {index === gallery.length - 1 && (
                <span className="gallery-more">{t("seeAllPhotos", { count: PHOTO_COUNT })}</span>
              )}
            </div>
          ))}
        </div>

        <div className="listing-layout">
          <div className="listing-content">
            <div className="listing-intro">
              <div className="badges">
                <span className="badge badge-dark">{isRent ? tListing("forRent") : tListing("forSale")}</span>
                {listing.sellerVerified && <VerifiedBadge label={tListing("propertyVerified")} />}
              </div>
              <h1>{listing.title[locale]}</h1>
              <p className="listing-place">
                <PinIcon />
                {property.district}, {property.zone} · {property.landmark[locale]}
              </p>
            </div>

            <div className="facts">
              {facts.map((fact) => (
                <div className="fact" key={fact.label}>
                  <span>{fact.label}</span>
                  <strong>{fact.value}</strong>
                </div>
              ))}
            </div>

            <section className="listing-section">
              <h2>{t("about")}</h2>
              <p className="listing-description">{listing.description[locale]}</p>
              <p className="fine-print">{t("demoOffer")}</p>
            </section>

            <section className="listing-section">
              <h2>{t("amenities")}</h2>
              <ul className="amenities">
                {property.amenities.map((code) => (
                  <li key={code}>
                    <span className="amenity-check">
                      <CheckIcon size={16} />
                    </span>
                    {tAmenities(code)}
                  </li>
                ))}
              </ul>
            </section>

            <section className="listing-section">
              <h2>{t("checksTitle")}</h2>
              {listing.sellerVerified ? (
                <div className="checks">
                  {checks.map((check) => (
                    <div className="check" key={check.title}>
                      <span className="check-dot">
                        <CheckIcon />
                      </span>
                      <span>
                        <strong>{check.title}</strong>
                        <span>{check.text}</span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="notice notice-warning">
                  <WarningIcon />
                  <span>
                    <strong>{t("notVerifiedTitle")}</strong> {t("notVerifiedText")}
                  </span>
                </p>
              )}
            </section>

            <section className="listing-section">
              <h2>{t("location")}</h2>
              <div className="location-map">
                <svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                  <rect width="800" height="300" fill="#EEE9DF" />
                  <path d="M0 230 C 200 210, 420 260, 800 220 L800 300 L0 300 Z" fill="#C3DAD6" />
                  <path d="M0 110 L800 80" stroke="#fff" strokeWidth="14" />
                  <path d="M260 0 L320 300" stroke="#fff" strokeWidth="12" />
                  <path d="M560 0 L520 300" stroke="#fff" strokeWidth="8" />
                  <path d="M0 180 L800 170" stroke="#F8F4EC" strokeWidth="6" />
                  <circle cx="420" cy="140" r="70" fill="#C9471D" fillOpacity=".14" stroke="#C9471D" strokeWidth="2" strokeDasharray="6 6" />
                  <circle cx="420" cy="140" r="9" fill="#C9471D" />
                </svg>
                <span className="location-note">
                  <LockIcon size={16} />
                  {t("approximateZone")}
                </span>
              </div>
            </section>

            <div className="notice notice-warning notice-lg">
              <WarningIcon size={22} />
              <span>
                <strong>{t("safetyTitle")}</strong>
                {t("safetyText")}
                <span className="report-link">{t("report")}</span>
              </span>
            </div>
          </div>

          <aside className="contact-card" id="visite">
            <div className="contact-price">
              <strong>{price}</strong>
              <span>{isRent ? tListing("perMonth") : tListing("salePrice")}</span>
            </div>
            {isRent && <span className="contact-sub">{t("depositNote")}</span>}

            <div className="seller">
              <span className="seller-avatar">{initials(listing.sellerName)}</span>
              <span className="seller-info">
                <strong>
                  {listing.sellerName} · {t("owner")}
                </strong>
                {listing.sellerVerified ? (
                  <VerifiedBadge label={t("identityVerified")} className="badge-plain" />
                ) : (
                  <span className="seller-pending">{t("identityPending")}</span>
                )}
              </span>
            </div>

            <div className="masked-phone">
              <span>
                <small>{t("phone")}</small>
                <strong>+229 •• •• •• ••</strong>
              </span>
              <LockIcon size={20} />
            </div>

            <VisitRequest sellerName={listing.sellerName} />

            <p className="contact-note">
              <LockIcon size={16} />
              {t("maskedNote")}
            </p>
          </aside>
        </div>
      </main>

      {/* Barre d'action fixe sur mobile (maquette PWA). */}
      <div className="mobile-cta">
        <span>
          <strong>{price}</strong>
          <small>{isRent ? tListing("byMonth") : tListing("salePrice")}</small>
        </span>
        <a className="btn btn-primary" href="#visite">
          <CalendarIcon />
          {t("requestVisit")}
        </a>
      </div>

      <SiteFooter />
    </div>
  );
}

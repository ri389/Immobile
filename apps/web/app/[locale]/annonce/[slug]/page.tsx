import {
  DISPLAY_TIME_ZONE,
  formatPriceXof,
  type ListingDetail,
  type Locale,
} from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { AreaMap } from "@/components/area-map";
import {
  CalendarIcon,
  CheckIcon,
  LockIcon,
  PinIcon,
  WarningIcon,
} from "@/components/icons";
import { ListingImage } from "@/components/listing-image";
import { ListingActions } from "@/components/listing-actions";
import {
  OwnerBanner,
  OwnerMobileAction,
  OwnerPanel,
  OwnerSwitch,
} from "@/components/listing-owner";
import { factSlots, profileOf } from "@/components/seller/property-profile";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VerifiedBadge } from "@/components/verified-badge";
import { ViewTracker } from "@/components/view-tracker";
import { VisitRequest } from "@/components/visit-request";
import { Link } from "@/i18n/navigation";
import { getListing, getReference, placeLabel, zoneName } from "@/lib/catalog";
import { alternatesFor } from "@/lib/site";

/** Fiche lue une seule fois par rendu, pour les métadonnées comme pour la page. */
async function load(slug: string): Promise<ListingDetail> {
  const result = await getListing(slug);
  if (!result.ok) notFound();
  return result.data;
}

/** Initiales affichées dans la pastille du vendeur. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .replace(/[^\p{L}]/gu, "")
    .slice(0, 2)
    .toUpperCase();
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/annonce/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const listing = await load(slug);
  const description =
    listing.description.length > 160
      ? `${listing.description.slice(0, 157)}…`
      : listing.description;
  const image = listing.cover?.urls?.["1600"];
  return {
    title: listing.title,
    description,
    alternates: alternatesFor(locale as Locale, `/annonce/${slug}`),
    // Image de couverture pour le partage WhatsApp (M4).
    openGraph: {
      title: listing.title,
      description,
      ...(image ? { images: [{ url: image }] } : {}),
    },
    // Une annonce qui n'est plus disponible reste consultable, mais n'est plus proposée aux moteurs.
    ...(listing.available ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function ListingPage({
  params,
}: PageProps<"/[locale]/annonce/[slug]">) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const [listing, reference, t, tListing, tLabels, tSeller] = await Promise.all(
    [
      load(slug),
      getReference(locale),
      getTranslations("ListingPage"),
      getTranslations("Listing"),
      getTranslations("Seller.editor.labels"),
      getTranslations("Seller"),
    ],
  );

  const isRent = listing.transaction === "rent";
  const price = formatPriceXof(listing.priceXof, locale);
  const unit = isRent
    ? listing.rentPeriod === "year"
      ? tListing("byYear")
      : tListing("byMonth")
    : tListing("salePrice");
  const shortUnit = isRent
    ? listing.rentPeriod === "year"
      ? tListing("perYear")
      : tListing("perMonth")
    : tListing("salePrice");
  const photos = listing.media.filter((media) => media.kind === "photo");
  const [cover, ...gallery] = photos;
  const thumbs = gallery.slice(0, 4);
  const sellerVerified = listing.seller.verificationLevel >= 1;
  const date = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
          dateStyle: "long",
          timeZone: DISPLAY_TIME_ZONE,
        }).format(new Date(iso))
      : null;
  const number = (value: number) =>
    value.toLocaleString(locale === "en" ? "en-US" : "fr-FR");
  const commune = listing.zonePath.find((zone) => zone.level === "commune");

  // Libellés et champs selon le type de bien (mêmes profils que le formulaire du vendeur).
  const facts = [
    { label: t("facts.type"), value: reference.typeLabel(listing.typeCode) },
    ...factSlots(profileOf(listing.typeCode, listing.category)).map((slot) => {
      if (slot.kind === "condition")
        return listing.condition
          ? {
              label: t("facts.condition"),
              value: t(`conditions.${listing.condition}`),
            }
          : null;
      if (slot.kind === "furnished")
        return listing.isFurnished !== null
          ? {
              label: tLabels(slot.label),
              value: listing.isFurnished ? t("yes") : t("no"),
            }
          : null;
      const value = listing[slot.key];
      if (!value && !(slot.key === "floor" && value === 0)) return null;
      const shown =
        slot.key === "floor" && value === 0
          ? t("groundFloor")
          : slot.key === "surfaceM2" || slot.key === "landSurfaceM2"
            ? `${number(value!)} m²`
            : String(value);
      return { label: tLabels(slot.label), value: shown };
    }),
  ].filter((fact): fact is { label: string; value: string } => fact !== null);

  const terms = isRent
    ? [
        listing.advanceMonths
          ? t("terms.advance", { count: listing.advanceMonths })
          : null,
        listing.depositMonths
          ? t("terms.deposit", { count: listing.depositMonths })
          : null,
        listing.agencyFeeXof
          ? t("terms.agencyFee", {
              amount: formatPriceXof(listing.agencyFeeXof, locale),
            })
          : t("terms.noAgencyFee"),
      ].filter(Boolean)
    : [];

  const checks = [
    sellerVerified ? { title: t("check1Title"), text: t("check1Text") } : null,
    listing.propertyVerified
      ? { title: t("check2Title"), text: t("check2Text") }
      : null,
    { title: t("check3Title"), text: t("check3Text") },
  ].filter((check): check is { title: string; text: string } => check !== null);

  const statusNotice = !listing.available
    ? listing.status === "closed"
      ? isRent
        ? t("unavailable.rented")
        : t("unavailable.sold")
      : t("unavailable.other")
    : listing.status === "under_offer"
      ? t("unavailable.underOffer")
      : null;

  return (
    <div className="listing-page">
      <ViewTracker listingId={listing.id} />
      <SiteHeader />
      <main className="wrap listing-main">
        <OwnerBanner sellerId={listing.seller.id} listingId={listing.id} />
        <div className="listing-topbar">
          <nav aria-label={t("breadcrumb")} className="breadcrumb">
            <Link href="/recherche">{t("back")}</Link>
            {listing.zonePath
              .filter((zone) => zone.level !== "department")
              .map((zone) => (
                <span key={zone.id} className="breadcrumb-zone">
                  <span aria-hidden="true">›</span>
                  <Link
                    href={{
                      pathname: "/recherche",
                      query: { zone: zone.slug },
                    }}
                  >
                    {zoneName(zone, locale)}
                  </Link>
                </span>
              ))}
            <span aria-hidden="true">›</span>
            <span className="current">
              {reference.typeLabel(listing.typeCode)}
            </span>
          </nav>
          <ListingActions
            listingId={listing.id}
            sellerId={listing.seller.id}
            title={listing.title}
          />
        </div>

        {statusNotice && (
          <p
            className="notice notice-warning listing-status-notice"
            role="status"
          >
            <WarningIcon />
            <span>{statusNotice}</span>
          </p>
        )}

        <div className={`gallery gallery-${Math.min(photos.length, 5)}`}>
          <div className="gallery-cover">
            <ListingImage
              media={cover}
              alt={listing.title}
              sizes="(max-width: 760px) 100vw, 50vw"
              priority
            />
            {photos.length > 1 && (
              <span className="gallery-count show-sm">1 / {photos.length}</span>
            )}
          </div>
          {thumbs.map((photo, index) => (
            <div className="gallery-thumb hide-sm" key={photo.id}>
              <ListingImage
                media={photo}
                alt={(locale === "en" ? photo.altEn : photo.altFr) ?? ""}
                sizes="25vw"
              />
              {index === thumbs.length - 1 &&
                photos.length > thumbs.length + 1 && (
                  <span className="gallery-more">
                    {t("seeAllPhotos", { count: photos.length })}
                  </span>
                )}
            </div>
          ))}
        </div>

        <div className="listing-layout">
          <div className="listing-content">
            <div className="listing-intro">
              <div className="badges">
                <span className="badge badge-dark">
                  {isRent ? tListing("forRent") : tListing("forSale")}
                </span>
                {listing.propertyVerified && (
                  <VerifiedBadge label={tListing("propertyVerified")} />
                )}
                {!listing.propertyVerified && sellerVerified && (
                  <VerifiedBadge label={tListing("verifiedSeller")} />
                )}
              </div>
              <h1>{listing.title}</h1>
              <p className="listing-place">
                <PinIcon />
                {placeLabel(listing.zonePath, locale)} · {listing.landmark}
              </p>
              <p className="listing-dates">
                {listing.publishedAt &&
                  t("publishedOn", { date: date(listing.publishedAt)! })}
                {listing.confirmedAt &&
                  listing.confirmedAt !== listing.publishedAt && (
                    <>
                      {" "}
                      · {t("confirmedOn", { date: date(listing.confirmedAt)! })}
                    </>
                  )}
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
              <p className="listing-description">{listing.description}</p>
            </section>

            {listing.amenities.length > 0 && (
              <section className="listing-section">
                <h2>{t("amenities")}</h2>
                <ul className="amenities">
                  {listing.amenities.map((code) => (
                    <li key={code}>
                      <span className="amenity-check">
                        <CheckIcon size={16} />
                      </span>
                      {reference.amenityLabel(code)}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="listing-section">
              <h2>{t("checksTitle")}</h2>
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
              {!sellerVerified && (
                <p className="notice notice-warning">
                  <WarningIcon />
                  <span>
                    <strong>{t("notVerifiedTitle")}</strong>{" "}
                    {t("notVerifiedText")}
                  </span>
                </p>
              )}
            </section>

            <section className="listing-section">
              <h2>{t("location")}</h2>
              <AreaMap
                area={listing.area}
                fallback={
                  <svg
                    viewBox="0 0 800 300"
                    preserveAspectRatio="xMidYMid slice"
                    aria-hidden="true"
                  >
                    <rect width="800" height="300" fill="#EEE9DF" />
                    <path
                      d="M0 230 C 200 210, 420 260, 800 220 L800 300 L0 300 Z"
                      fill="#C3DAD6"
                    />
                    <path d="M0 110 L800 80" stroke="#fff" strokeWidth="14" />
                    <path d="M260 0 L320 300" stroke="#fff" strokeWidth="12" />
                    <path d="M560 0 L520 300" stroke="#fff" strokeWidth="8" />
                    <path
                      d="M0 180 L800 170"
                      stroke="#F8F4EC"
                      strokeWidth="6"
                    />
                    <circle
                      cx="420"
                      cy="140"
                      r="70"
                      fill="#C9471D"
                      fillOpacity=".14"
                      stroke="#C9471D"
                      strokeWidth="2"
                      strokeDasharray="6 6"
                    />
                    <circle cx="420" cy="140" r="9" fill="#C9471D" />
                  </svg>
                }
              >
                <span className="location-note">
                  <LockIcon size={16} />
                  {t("approximateZone")}
                </span>
              </AreaMap>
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
              <span>{unit}</span>
            </div>
            {listing.negotiable && (
              <span className="contact-sub">{t("negotiable")}</span>
            )}
            {terms.length > 0 && (
              <ul className="contact-terms">
                {terms.map((term) => (
                  <li key={term}>{term}</li>
                ))}
              </ul>
            )}

            <div className="seller">
              <span className="seller-avatar">
                {initials(
                  listing.seller.businessName ?? listing.seller.displayName,
                )}
              </span>
              <span className="seller-info">
                <strong>
                  {listing.seller.businessName ?? listing.seller.displayName} ·{" "}
                  {t(`sellerTypes.${listing.seller.sellerType}`)}
                </strong>
                {sellerVerified ? (
                  <VerifiedBadge
                    label={t("identityVerified")}
                    className="badge-plain"
                  />
                ) : (
                  <span className="seller-pending">{t("identityPending")}</span>
                )}
                <small className="seller-since">
                  {t("memberSince", {
                    date: date(listing.seller.memberSince)!,
                  })}
                </small>
              </span>
            </div>

            {/* Le vendeur qui consulte sa propre annonce voit ses outils, pas les actions des visiteurs. */}
            <OwnerSwitch
              sellerId={listing.seller.id}
              placeholder={
                <div className="contact-placeholder" aria-hidden="true" />
              }
              owner={
                <OwnerPanel
                  listingId={listing.id}
                  status={listing.status}
                  statusLabel={tSeller(`status.${listing.status}`)}
                  viewCount={listing.viewCount}
                />
              }
              visitor={
                <>
                  <div className="masked-phone">
                    <span>
                      <small>{t("phone")}</small>
                      <strong>+229 •• •• •• ••</strong>
                    </span>
                    <LockIcon size={20} />
                  </div>

                  {listing.available && listing.status === "published" && (
                    <VisitRequest
                      listingId={listing.id}
                      sellerName={listing.seller.displayName}
                    />
                  )}
                  {!listing.available && commune && (
                    <Link
                      className="btn btn-primary btn-block"
                      href={{
                        pathname: "/recherche",
                        query: {
                          zone: commune.slug,
                          transaction: listing.transaction,
                        },
                      }}
                    >
                      {t("similarIn", { zone: zoneName(commune, locale) })}
                    </Link>
                  )}

                  <p className="contact-note">
                    <LockIcon size={16} />
                    {t("maskedNote")}
                  </p>
                </>
              }
            />
          </aside>
        </div>
      </main>

      {/* Barre d'action fixe sur mobile (maquette PWA). */}
      {listing.available && (
        <div className="mobile-cta">
          <span>
            <strong>{price}</strong>
            <small>{shortUnit}</small>
          </span>
          <OwnerSwitch
            sellerId={listing.seller.id}
            owner={<OwnerMobileAction listingId={listing.id} />}
            visitor={
              <a className="btn btn-primary" href="#visite">
                <CalendarIcon />
                {t("requestVisit")}
              </a>
            }
          />
        </div>
      )}

      <SiteFooter />
    </div>
  );
}

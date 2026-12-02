import { formatPriceXof, type Locale } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { photoUrl, type DemoListing } from "@/lib/demo-listings";
import { AreaIcon, BathIcon, BedIcon, HeartIcon } from "./icons";
import { VerifiedBadge } from "./verified-badge";

/** Carte d'annonce des résultats de recherche. */
export function ListingCard({ listing, priority = false }: { listing: DemoListing; priority?: boolean }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("Listing");
  const tTypes = useTranslations("PropertyTypes");
  const { property } = listing;
  const isRent = listing.transaction === "rent";

  return (
    <article className="listing-card">
      <Link className="listing-card-link" href={`/annonce/${listing.slug}`}>
        <div className="listing-card-photo">
          <Image
            src={photoUrl(property.photos[0])}
            alt=""
            fill
            sizes="(max-width: 760px) 100vw, (max-width: 1280px) 50vw, 33vw"
            loading={priority ? "eager" : "lazy"}
          />
          <span className="chip-on-photo">
            {listing.tag ? t(`tags.${listing.tag}`) : isRent ? t("forRent") : t("forSale")}
          </span>
          <span className="fav-on-photo" aria-hidden="true">
            <HeartIcon />
          </span>
        </div>
        <div className="listing-card-body">
          <div className="listing-card-price-row">
            <span className="listing-card-price">
              <strong>{formatPriceXof(listing.priceXof, locale)}</strong>
              {isRent && <small>{t("perMonth")}</small>}
            </span>
            {listing.sellerVerified && <VerifiedBadge label={t("verified")} />}
          </div>
          <h3>{listing.title[locale]}</h3>
          <p className="listing-card-place">
            {tTypes(property.typeCode)} · {property.district}, {property.zone}
          </p>
          <div className="listing-card-specs">
            {property.bedrooms > 0 && (
              <span>
                <BedIcon />
                {t("bedroomsShort", { count: property.bedrooms })}
              </span>
            )}
            {property.bathrooms > 0 && (
              <span>
                <BathIcon />
                {t("bathroomsShort", { count: property.bathrooms })}
              </span>
            )}
            <span>
              <AreaIcon />
              {property.surfaceM2} m²
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}

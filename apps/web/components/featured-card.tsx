import { formatPriceXof, type ListingCard, type Locale } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { placeLabel } from "@/lib/catalog";
import { ShieldCheckIcon } from "./icons";
import { usePriceUnit } from "./listing-card";
import { ListingImage } from "./listing-image";

/** Grande carte verticale de « La sélection » sur l'accueil. */
export function FeaturedCard({ listing }: { listing: ListingCard }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("Listing");
  const unit = usePriceUnit(listing, true);
  const surface = listing.surfaceM2 ?? listing.landSurfaceM2;
  const details = [
    placeLabel(listing.zonePath, locale),
    listing.bedrooms ? t("bedroomsShort", { count: listing.bedrooms }) : null,
    surface ? `${surface.toLocaleString(locale === "en" ? "en-US" : "fr-FR")} m²` : null,
  ].filter(Boolean);

  return (
    <Link className="featured-card reveal" href={`/annonce/${listing.slug}`}>
      <div className="featured-card-photo">
        <ListingImage media={listing.cover} alt="" sizes="(max-width: 760px) 100vw, 33vw" />
        <span className="featured-card-tx">{listing.transaction === "rent" ? t("forRent") : t("forSale")}</span>
        {listing.sellerVerificationLevel >= 1 && (
          <span className="featured-card-verified">
            <ShieldCheckIcon size={14} />
            {t("verifiedSeller")}
          </span>
        )}
      </div>
      <div className="featured-card-body">
        <div>
          <h3 className="serif">{listing.title}</h3>
          <p>{details.join(" · ")}</p>
        </div>
        <span className="featured-card-price">
          <strong>{formatPriceXof(listing.priceXof, locale)}</strong>
          <small>{unit}</small>
        </span>
      </div>
    </Link>
  );
}

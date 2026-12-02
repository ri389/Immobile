import { formatPriceXof, type Locale } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { photoUrl, type DemoListing } from "@/lib/demo-listings";
import { ShieldCheckIcon } from "./icons";

/** Grande carte verticale de « La sélection » sur l'accueil. */
export function FeaturedCard({ listing }: { listing: DemoListing }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("Listing");
  const { property } = listing;
  const isRent = listing.transaction === "rent";

  return (
    <Link className="featured-card reveal" href={`/annonce/${listing.slug}`}>
      <div className="featured-card-photo">
        <Image src={photoUrl(property.photos[0])} alt="" fill sizes="(max-width: 760px) 100vw, 33vw" />
        <span className="featured-card-tx">{isRent ? t("forRent") : t("forSale")}</span>
        {listing.sellerVerified && (
          <span className="featured-card-verified">
            <ShieldCheckIcon size={14} />
            {t("propertyVerified")}
          </span>
        )}
      </div>
      <div className="featured-card-body">
        <div>
          <h3 className="serif">{listing.title[locale]}</h3>
          <p>
            {property.district}, {property.zone} · {t("bedroomsShort", { count: property.bedrooms })} ·{" "}
            {property.surfaceM2} m²
          </p>
        </div>
        <span className="featured-card-price">
          <strong>{formatPriceXof(listing.priceXof, locale)}</strong>
          <small>{isRent ? t("byMonth") : t("salePrice")}</small>
        </span>
      </div>
    </Link>
  );
}

import { formatPriceXof } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { DemoListing } from "@/lib/demo-listings";
import { ListingScene } from "./listing-scene";

export function ListingCard({ listing }: { listing: DemoListing }) {
  const locale = useLocale();
  const t = useTranslations("Listing");
  const tTypes = useTranslations("PropertyTypes");
  const { property } = listing;

  return (
    <article className="listing-card">
      <Link className="listing-card-link" href={`/annonce/${listing.slug}`}>
        <ListingScene scene={property.scene} />
        <div className="listing-card-body">
          <div className="listing-meta-row">
            <span className="transaction-label">
              {listing.transaction === "rent" ? t("forRent") : t("forSale")}
            </span>
            {listing.sellerVerified && (
              <span className="verified-label">
                <span aria-hidden="true">✓</span> {t("sellerChecked")}
              </span>
            )}
          </div>
          <h3>{listing.title[locale]}</h3>
          <p className="listing-location">
            <span className="pin-icon" aria-hidden="true" />
            {property.district}, {property.zone}
          </p>
          <div className="listing-specs">
            <span>{tTypes(property.typeCode)}</span>
            <span>{property.surfaceM2} m²</span>
            {property.bedrooms > 0 && <span>{t("bedroomsShort", { count: property.bedrooms })}</span>}
          </div>
          <div className="listing-card-footer">
            <strong>
              {formatPriceXof(listing.priceXof, locale)}
              {listing.transaction === "rent" && <small>{t("perMonth")}</small>}
            </strong>
            <span className="card-arrow" aria-hidden="true">
              ↗
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}

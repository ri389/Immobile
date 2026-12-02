import { formatPriceXof, type ListingCard as ListingCardData, type Locale } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { placeLabel } from "@/lib/catalog";
import { AreaIcon, BathIcon, BedIcon, HeartIcon } from "./icons";
import { ListingImage } from "./listing-image";
import { VerifiedBadge } from "./verified-badge";

const NEW_DAYS = 7;

/** Mention sur la photo : statut particulier, meublé, nouveauté, sinon « À louer / À vendre ». */
export function useListingChip(listing: ListingCardData) {
  const t = useTranslations("Listing");
  if (listing.status === "under_offer") return t("status.underOffer");
  if (listing.status === "closed") return listing.transaction === "rent" ? t("status.rented") : t("status.sold");
  if (listing.isFurnished) return t("tags.furnished");
  const published = listing.publishedAt ? Date.parse(listing.publishedAt) : 0;
  // eslint-disable-next-line react-hooks/purity -- rendu serveur : l'heure de la requête suffit.
  if (published && Date.now() - published < NEW_DAYS * 86_400_000) return t("tags.new");
  return listing.transaction === "rent" ? t("forRent") : t("forSale");
}

/** « / mois », « / an » ou rien pour une vente. */
export function usePriceUnit(listing: Pick<ListingCardData, "transaction" | "rentPeriod">, long = false) {
  const t = useTranslations("Listing");
  if (listing.transaction !== "rent") return long ? t("salePrice") : "";
  if (listing.rentPeriod === "year") return long ? t("byYear") : t("perYear");
  return long ? t("byMonth") : t("perMonth");
}

/** Carte d'annonce des résultats de recherche. */
export function ListingCard({
  listing,
  typeLabel,
  priority = false,
}: {
  listing: ListingCardData;
  typeLabel: string;
  priority?: boolean;
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations("Listing");
  const chip = useListingChip(listing);
  const unit = usePriceUnit(listing);
  const surface = listing.surfaceM2 ?? listing.landSurfaceM2;

  return (
    <article className="listing-card" data-status={listing.status}>
      <Link className="listing-card-link" href={`/annonce/${listing.slug}`}>
        <div className="listing-card-photo">
          <ListingImage
            media={listing.cover}
            alt=""
            sizes="(max-width: 760px) 100vw, (max-width: 1280px) 50vw, 33vw"
            priority={priority}
          />
          <span className="chip-on-photo">{chip}</span>
          <span className="fav-on-photo" aria-hidden="true">
            <HeartIcon />
          </span>
        </div>
        <div className="listing-card-body">
          <div className="listing-card-price-row">
            <span className="listing-card-price">
              <strong>{formatPriceXof(listing.priceXof, locale)}</strong>
              {unit && <small>{unit}</small>}
            </span>
            {listing.sellerVerificationLevel >= 1 && <VerifiedBadge label={t("verified")} />}
          </div>
          <h3>{listing.title}</h3>
          <p className="listing-card-place">
            {typeLabel} · {placeLabel(listing.zonePath, locale)}
          </p>
          <div className="listing-card-specs">
            {!!listing.bedrooms && (
              <span>
                <BedIcon />
                {t("bedroomsShort", { count: listing.bedrooms })}
              </span>
            )}
            {!!listing.bathrooms && (
              <span>
                <BathIcon />
                {t("bathroomsShort", { count: listing.bathrooms })}
              </span>
            )}
            {surface && (
              <span>
                <AreaIcon />
                {surface.toLocaleString(locale === "en" ? "en-US" : "fr-FR")} m²
              </span>
            )}
          </div>
        </div>
      </Link>
    </article>
  );
}

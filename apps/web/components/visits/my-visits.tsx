"use client";

import { VISIT_CANCEL_REASON_LABELS, type Locale, type VisitRequestDto } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useSession } from "@/lib/session";
import { visitsApi } from "@/lib/visits-api";
import { CheckIcon, PhoneIcon, PinIcon, WarningIcon } from "../icons";
import { ListingImage } from "../listing-image";
import { EmptyPhoto } from "../page-banner";
import { CancelVisitForm } from "./cancel-visit-form";
import { useVisitFormat } from "./visit-inbox";

/** Suivi des demandes de visite envoyées (M10) : réponses, adresse révélée, choix d'un créneau proposé. */
export function MyVisits() {
  const t = useTranslations("Visits.mine");
  const tStatus = useTranslations("Visits.status");
  const tInbox = useTranslations("Visits.inbox");
  const format = useVisitFormat();
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const highlight = useSearchParams().get("visite");
  const [visits, setVisits] = useState<VisitRequestDto[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const locale = useLocale() as Locale;

  useEffect(() => {
    if (session.status === "anonymous") router.replace({ pathname: "/connexion", query: { next: pathname } });
    if (session.status !== "authenticated") return;
    let active = true;
    void visitsApi.mine().then((result) => active && setVisits(result.ok ? result.data : []));
    return () => {
      active = false;
    };
  }, [session.status, router, pathname]);

  useEffect(() => {
    if (highlight && visits) document.getElementById(`visite-${highlight}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight, visits]);

  if (visits === null) return <p className="seller-status">…</p>;
  if (visits.length === 0) {
    return (
      <div className="empty-state motif-houses">
        <EmptyPhoto image="/photos/salon.jpg" />
        <p>{t("empty")}</p>
        <Link className="btn btn-primary" href="/recherche">
          {t("browse")}
        </Link>
      </div>
    );
  }

  async function act(id: string, action: () => ReturnType<typeof visitsApi.cancel>) {
    setBusy(id);
    setFailed(null);
    const result = await action();
    setBusy(null);
    if (result.ok) setVisits((current) => current?.map((visit) => (visit.id === id ? result.data : visit)) ?? null);
    else setFailed(id);
    return result.ok;
  }

  return (
    <ul className="my-visits">
      {visits.map((visit) => {
        const accepted = visit.slots.find((slot) => slot.id === visit.acceptedSlotId);
        const name = visit.counterpart.displayName;
        return (
          <li key={visit.id} id={`visite-${visit.id}`} className={`visit-card${highlight === visit.id ? " is-highlighted" : ""}`}>
            <div className="visit-card-top">
              <Link className="visit-card-photo" href={`/annonce/${visit.listing.slug}`}>
                <ListingImage media={visit.listing.cover} alt="" sizes="96px" />
              </Link>
              <div className="visit-card-who">
                <span className={`visit-status status-${visit.status}`}>{tStatus(visit.status)}</span>
                <Link className="visit-card-listing-link" href={`/annonce/${visit.listing.slug}`}>
                  {visit.listing.title}
                </Link>
                <span className="visit-card-meta">
                  {accepted ? (
                    <b>{format.slot(accepted.startsAt)}</b>
                  ) : (
                    visit.slots
                      .filter((slot) => slot.proposedBy === "client")
                      .map((slot) => format.slot(slot.startsAt))
                      .join(" · ")
                  )}
                </span>
              </div>
            </div>

            {visit.status === "requested" && <p className="visit-card-hint">{t("waiting", { name, date: format.date(visit.expiresAt) })}</p>}

            {visit.status === "reschedule_proposed" && (
              <>
                <span className="visit-card-hint">{t("sellerProposes", { name })}</span>
                <div className="visit-accept-slots">
                  {visit.slots
                    .filter((slot) => slot.proposedBy === "seller")
                    .map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        className="visit-accept"
                        disabled={busy === visit.id}
                        onClick={() => act(visit.id, () => visitsApi.accept(visit.id, slot.id))}
                      >
                        <CheckIcon size={16} />
                        <span>{format.slot(slot.startsAt)}</span>
                        <b>{t("choose")}</b>
                      </button>
                    ))}
                </div>
              </>
            )}

            {visit.status === "accepted" && visit.address && (
              <div className="visit-address">
                <strong>{t("address")}</strong>
                <p>
                  <PinIcon size={15} />
                  {t("landmark", { landmark: visit.address.landmark })}
                </p>
                {visit.address.location && (
                  <a
                    className="inline-link"
                    target="_blank"
                    rel="noreferrer noopener"
                    href={`https://www.openstreetmap.org/?mlat=${visit.address.location.lat}&mlon=${visit.address.location.lng}#map=18/${visit.address.location.lat}/${visit.address.location.lng}`}
                  >
                    {t("openMap")}
                  </a>
                )}
                <p>
                  <PhoneIcon size={15} />
                  {visit.counterpart.phone ? t("sellerPhone", { name, phone: visit.counterpart.phone }) : t("noSellerPhone", { name })}
                </p>
                <p className="notice notice-soft">
                  <WarningIcon />
                  <span>{t("safety")}</span>
                </p>
              </div>
            )}

            {visit.status === "refused" && visit.refusalReason && <p className="visit-card-hint">{t("refusal", { reason: visit.refusalReason })}</p>}
            {failed === visit.id && (
              <p className="form-status form-status-error" role="alert">
                {tInbox("error")}
              </p>
            )}

            {visit.cancellation && (
              <p className="visit-card-hint">
                {visit.cancellation.by === "client"
                  ? t("cancelledByMe", {
                      reason: VISIT_CANCEL_REASON_LABELS[visit.cancellation.reason][locale],
                    })
                  : t("cancelledBySeller", {
                      name,
                      reason: VISIT_CANCEL_REASON_LABELS[visit.cancellation.reason][locale],
                    })}
                {visit.cancellation.note && <> « {visit.cancellation.note} »</>}
              </p>
            )}

            {["requested", "reschedule_proposed", "accepted"].includes(visit.status) &&
              (cancelling === visit.id ? (
                <CancelVisitForm
                  role="client"
                  counterpart={name}
                  busy={busy === visit.id}
                  onBack={() => setCancelling(null)}
                  onConfirm={async (reason, note) => {
                    if (await act(visit.id, () => visitsApi.cancel(visit.id, reason, note))) setCancelling(null);
                  }}
                />
              ) : (
                <div className="visit-card-secondary">
                  <button type="button" className="link-button visit-refuse" onClick={() => setCancelling(visit.id)}>
                    {tInbox("cancel")}
                  </button>
                </div>
              ))}
          </li>
        );
      })}
    </ul>
  );
}

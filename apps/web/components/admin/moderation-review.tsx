"use client";

import { DISPLAY_TIME_ZONE, formatPriceXof, type Locale, type ModerationListing } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { moderationApi } from "@/lib/moderation-api";
import { fetchReference, type Labeled } from "@/lib/seller-api";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, FileIcon, ListIcon, PinIcon, ShieldCheckIcon, TrashIcon, UserIcon, WarningIcon } from "../icons";
import { ListingImage } from "../listing-image";
import { EditorSection, type PropertyType } from "../seller/new-listing";
import { factSlots, profileOf } from "../seller/property-profile";
import { isKnownFlag, SERIOUS_FLAGS } from "./flags";
import { ReviewMap } from "./review-map";

type Decision = "approve" | "reject" | "suspend" | "reinstate" | "delete";
type Notice = { kind: "done" | "error"; text: string } | null;

/** Fiche d'examen d'une annonce (M15) : tout ce qu'il faut pour décider, et la décision. */
export function ModerationReview({ listingId }: { listingId: string }) {
  const t = useTranslations("Admin");
  const tSeller = useTranslations("Seller");
  const tPage = useTranslations("ListingPage");
  const locale = useLocale() as Locale;
  const [listing, setListing] = useState<ModerationListing | null>(null);
  const [failed, setFailed] = useState(false);
  const [types, setTypes] = useState<PropertyType[]>([]);
  const [amenities, setAmenities] = useState<Labeled[]>([]);
  const [nextId, setNextId] = useState<string | null>(null);
  const [mode, setMode] = useState<"reject" | "suspend" | "delete" | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [proofBusy, setProofBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await moderationApi.listing(listingId);
    if (result.ok) setListing(result.data);
    else setFailed(true);
  }, [listingId]);

  useEffect(() => {
    let active = true;
    void Promise.all([moderationApi.listing(listingId), fetchReference(), moderationApi.queue("pending", 1, 2)]).then(
      ([result, reference, queue]) => {
        if (!active) return;
        setTypes(reference.types);
        setAmenities(reference.amenities);
        if (result.ok) setListing(result.data);
        else setFailed(true);
        if (queue.ok) setNextId(queue.data.items.find((item) => item.id !== listingId)?.id ?? null);
      },
    );
    return () => {
      active = false;
    };
  }, [listingId]);

  function openReason(next: "reject" | "suspend" | "delete") {
    setReason("");
    setNotice(null);
    setMode(next);
  }

  async function decide(decision: Decision) {
    setSending(true);
    setNotice(null);
    const text = reason.trim();
    if (decision === "delete") {
      const removed = await moderationApi.remove(listingId, text);
      setSending(false);
      if (removed.ok) setDeleted(true);
      else setNotice({ kind: "error", text: t("errors.generic") });
      return;
    }
    const result =
      decision === "approve"
        ? await moderationApi.approve(listingId)
        : decision === "reinstate"
          ? await moderationApi.reinstate(listingId)
          : decision === "reject"
            ? await moderationApi.reject(listingId, text)
            : await moderationApi.suspend(listingId, text);
    setSending(false);
    if (result.ok) {
      setListing(result.data);
      setMode(null);
      setReason("");
      setNotice({ kind: "done", text: t(`done.${decision}`) });
      return;
    }
    setNotice({ kind: "error", text: t(result.code === "invalid_transition" ? "errors.invalid_transition" : "errors.generic") });
    if (result.code === "invalid_transition") void load();
  }

  async function reviewProof(proofId: string, decision: "approve" | "reject") {
    setProofBusy(proofId);
    const result = await moderationApi.reviewProof(proofId, decision);
    setProofBusy(null);
    if (result.ok) void load();
    else setNotice({ kind: "error", text: t("errors.generic") });
  }

  if (failed) {
    return (
      <div className="seller-status" role="alert">
        <p>{t("error")}</p>
        <Link className="btn btn-outline" href="/admin/annonces">
          {t("backToQueue")}
        </Link>
      </div>
    );
  }
  if (deleted) {
    return (
      <div className="empty-state motif-houses" role="status">
        <span className="empty-icon">
          <CheckIcon size={24} />
        </span>
        <h2>{t("deletedTitle")}</h2>
        <p>{t("deleted")}</p>
        <div className="review-actions">
          <Link className="btn btn-outline" href="/admin/annonces">
            {t("backToQueue")}
          </Link>
          {nextId && (
            <Link className="btn btn-primary" href={`/admin/annonces/${nextId}`}>
              {t("nextInQueue")}
              <ArrowRightIcon size={18} />
            </Link>
          )}
        </div>
      </div>
    );
  }
  if (!listing) return <p className="seller-status">{t("loading")}</p>;

  const isRent = listing.transaction === "rent";
  const typeLabel = (() => {
    const type = types.find((item) => item.code === listing.typeCode);
    return type ? (locale === "en" ? type.labelEn : type.labelFr) : listing.typeCode;
  })();
  const number = (value: number) => value.toLocaleString(locale === "en" ? "en-US" : "fr-FR");
  const date = (iso: string, withTime = false) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
      dateStyle: "long",
      ...(withTime ? { timeStyle: "short" } : {}),
      timeZone: DISPLAY_TIME_ZONE,
    }).format(new Date(iso));
  const place = listing.zonePath.filter((zone) => zone.level !== "department").map((zone) => (locale === "en" ? zone.nameEn : zone.nameFr)).join(", ");
  const photos = listing.media.filter((item) => item.kind !== "video_link");
  const video = listing.media.find((item) => item.kind === "video_link");
  const facts = [
    { label: tPage("facts.type"), value: typeLabel },
    ...factSlots(profileOf(listing.typeCode, listing.category)).map((slot) => {
      if (slot.kind === "condition") return listing.condition ? { label: tPage("facts.condition"), value: tPage(`conditions.${listing.condition}`) } : null;
      if (slot.kind === "furnished")
        return listing.isFurnished !== null ? { label: tSeller(`editor.labels.${slot.label}`), value: listing.isFurnished ? tPage("yes") : tPage("no") } : null;
      const value = listing[slot.key];
      if (value === null || value === undefined) return null;
      const shown = slot.key === "floor" && value === 0 ? tPage("groundFloor") : slot.key === "surfaceM2" || slot.key === "landSurfaceM2" ? `${number(value)} m²` : String(value);
      return { label: tSeller(`editor.labels.${slot.label}`), value: shown };
    }),
  ].filter((fact): fact is { label: string; value: string } => fact !== null);
  const priceLines = [
    isRent ? `${formatPriceXof(listing.priceXof, locale)} / ${tSeller(listing.rentPeriod === "year" ? "editor.perYear" : "editor.perMonth").toLowerCase()}` : formatPriceXof(listing.priceXof, locale),
    listing.negotiable ? tSeller("editor.negotiable") : null,
    isRent && listing.advanceMonths ? `${tSeller("editor.advanceMonths")} : ${listing.advanceMonths} ${tSeller("editor.months")}` : null,
    isRent && listing.depositMonths ? `${tSeller("editor.depositMonths")} : ${listing.depositMonths} ${tSeller("editor.months")}` : null,
    listing.agencyFeeXof ? `${tSeller("editor.agencyFee")} : ${formatPriceXof(listing.agencyFeeXof, locale)}` : null,
  ].filter(Boolean) as string[];
  const amenityLabels = listing.amenities.map((code) => {
    const amenity = amenities.find((item) => item.code === code);
    return amenity ? (locale === "en" ? amenity.labelEn : amenity.labelFr) : code;
  });
  const canReject = listing.status === "pending";
  const canSuspend = ["pending", "published", "under_offer"].includes(listing.status);
  const helpKey = listing.status === "pending" ? "pending" : listing.status === "suspended" ? "suspended" : ["published", "under_offer"].includes(listing.status) ? "live" : "other";
  const presets = (mode === "delete" ? t.raw("deletePresets") : t.raw("presets")) as string[];

  return (
    <div className="review">
      <div className="editor-head">
        <Link href="/admin/annonces" className="link-button">
          <ArrowLeftIcon size={16} /> {t("backToQueue")}
        </Link>
        <span className={`status-badge status-${listing.status}`}>{tSeller(`status.${listing.status}`)}</span>
        {["published", "under_offer"].includes(listing.status) && (
          <Link href={`/annonce/${listing.slug}`} className="link-button review-public-link">
            {t("viewPublic")}
          </Link>
        )}
      </div>

      <div className="review-layout">
        <div className="review-main">
          <header className="review-head">
            <div className="admin-row-tags">
              <span className="badge badge-dark">{tSeller(`transactions.${listing.transaction}`)}</span>
              <span className="admin-row-type">{typeLabel}</span>
            </div>
            <h2 className="serif review-title">{listing.title || tSeller("untitled")}</h2>
            <p className="admin-row-meta">
              <PinIcon size={15} />
              {place}
            </p>
            <p className="review-price">{priceLines[0]}</p>
          </header>

          {photos.length > 0 && (
            <ol className="review-photos">
              {photos.map((photo, index) => (
                <li key={photo.id} className={index === 0 ? "is-cover" : undefined}>
                  <ListingImage media={photo} alt="" sizes={index === 0 ? "(max-width: 900px) 100vw, 640px" : "220px"} priority={index === 0} />
                </li>
              ))}
            </ol>
          )}

          <section className="review-block">
            <h3>{t("sections.description")}</h3>
            <p className="listing-description">{listing.description}</p>
          </section>

          <section className="review-block">
            <h3>{t("sections.facts")}</h3>
            <div className="facts">
              {facts.map((fact) => (
                <div className="fact" key={fact.label}>
                  <span>{fact.label}</span>
                  <strong>{fact.value}</strong>
                </div>
              ))}
            </div>
            {amenityLabels.length > 0 && (
              <div className="review-amenities">
                {amenityLabels.map((label) => (
                  <span key={label} className="flag-chip is-none">
                    <CheckIcon size={13} />
                    {label}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="review-block">
            <h3>{t("sections.price")}</h3>
            <ul className="review-lines">
              {priceLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          <section className="review-block">
            <h3>{t("sections.location")}</h3>
            <p className="field-help">{t("sections.locationHint")}</p>
            {listing.location && <ReviewMap point={listing.location} />}
            <p className="review-landmark">
              <strong>{t("sections.landmark")} :</strong> {listing.landmark}
            </p>
          </section>

          {video?.externalUrl && (
            <section className="review-block">
              <h3>{t("sections.video")}</h3>
              <a href={video.externalUrl} target="_blank" rel="noreferrer noopener" className="inline-link">
                {video.externalUrl}
              </a>
            </section>
          )}
        </div>

        <aside className="review-side">
          <EditorSection icon={<ShieldCheckIcon size={18} />} title={t("sections.decision")} hint={t(`decisionHelp.${helpKey}`)}>
            {notice && (
              <p className={`form-status${notice.kind === "error" ? " form-status-error" : ""}`} role={notice.kind === "error" ? "alert" : "status"}>
                {notice.text}
              </p>
            )}
            {mode ? (
              <div className="review-reason">
                {mode === "delete" && (
                  <p className="notice notice-warning">
                    <WarningIcon />
                    <span>{t("deleteWarning")}</span>
                  </p>
                )}
                <label className="field">
                  <span className="field-label">{t("reasonLabel")}</span>
                  <textarea
                    className="textarea"
                    rows={4}
                    maxLength={1000}
                    value={reason}
                    placeholder={t("reasonPlaceholder")}
                    onChange={(event) => setReason(event.target.value)}
                  />
                  <span className="field-help">{t("reasonHelp")}</span>
                </label>
                <div className="option-field">
                  <span className="field-label">{t("reasonPresets")}</span>
                  <div className="type-pills">
                    {presets.map((preset) => (
                      <button key={preset} type="button" className="type-pill review-preset" aria-pressed={reason === preset} onClick={() => setReason(preset)}>
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="review-actions">
                  <button type="button" className="btn btn-outline" onClick={() => setMode(null)} disabled={sending}>
                    {t("actions.cancel")}
                  </button>
                  <button
                    type="button"
                    className={`btn ${mode === "delete" ? "btn-danger" : "btn-primary"}`}
                    onClick={() => decide(mode)}
                    disabled={sending || reason.trim().length < 5}
                  >
                    {sending
                      ? t("actions.sending")
                      : mode === "reject"
                        ? t("actions.confirmReject")
                        : mode === "suspend"
                          ? t("actions.confirmSuspend")
                          : t("actions.confirmDelete")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="decision">
                {notice?.kind === "done" && nextId && (
                  <Link className="btn btn-primary btn-block decision-btn" href={`/admin/annonces/${nextId}`}>
                    {t("nextInQueue")}
                    <ArrowRightIcon size={18} />
                  </Link>
                )}
                {(listing.status === "pending" || listing.status === "suspended") && (
                  <button
                    type="button"
                    className={`btn ${notice?.kind === "done" && nextId ? "btn-outline" : "btn-primary"} btn-block decision-btn`}
                    onClick={() => decide(listing.status === "pending" ? "approve" : "reinstate")}
                    disabled={sending}
                  >
                    <CheckIcon size={18} />
                    {sending ? t("actions.sending") : listing.status === "pending" ? t("actions.approve") : t("actions.reinstate")}
                  </button>
                )}
                {(canReject || canSuspend) && (
                  <div className="decision-secondary">
                    {canReject && (
                      <button type="button" className="btn btn-outline decision-btn-sm" onClick={() => openReason("reject")} disabled={sending}>
                        {t("actions.reject")}
                      </button>
                    )}
                    {canSuspend && (
                      <button type="button" className="btn btn-outline decision-btn-sm" onClick={() => openReason("suspend")} disabled={sending}>
                        {t("actions.suspend")}
                      </button>
                    )}
                  </div>
                )}
                <button type="button" className="decision-danger" onClick={() => openReason("delete")} disabled={sending}>
                  <TrashIcon size={16} />
                  {t("actions.delete")}
                </button>
              </div>
            )}
          </EditorSection>

          <EditorSection icon={<ListIcon size={18} />} title={t("sections.flags")} hint={t("sections.flagsHint")}>
            {listing.flags.length === 0 ? (
              <span className="flag-chip is-none">{t("noFlags")}</span>
            ) : (
              <ul className="review-flags">
                {listing.flags.map((flag) => (
                  <li key={flag} className={SERIOUS_FLAGS.has(flag) ? "is-serious" : undefined}>
                    {SERIOUS_FLAGS.has(flag) ? <WarningIcon size={16} /> : <span className="review-flag-dot" aria-hidden="true" />}
                    {isKnownFlag(flag) ? t(`flags.${flag}`) : flag}
                  </li>
                ))}
              </ul>
            )}
          </EditorSection>

          <EditorSection icon={<UserIcon size={18} />} title={t("sections.seller")}>
            <dl className="review-seller">
              <div>
                <dt>{listing.seller.businessName ?? listing.seller.displayName}</dt>
                <dd>{tSeller(`sellerTypes.${listing.seller.sellerType}`)}</dd>
              </div>
              <div>
                <dt>{tSeller(`levels.${listing.seller.verificationLevel}` as "levels.0")}</dt>
                <dd>{t("memberSince", { date: date(listing.seller.memberSince) })}</dd>
              </div>
              <div>
                <dd>
                  <a className="inline-link" href={`mailto:${listing.seller.email}`}>
                    {listing.seller.email}
                  </a>
                </dd>
              </div>
            </dl>
          </EditorSection>

          <EditorSection icon={<FileIcon size={18} />} title={t("sections.proofs")} hint={listing.ownershipProofs.length > 0 ? t("sections.proofsHint") : undefined}>
            {listing.ownershipProofs.length === 0 ? (
              <p className="field-help">{t("noProofs")}</p>
            ) : (
              <ul className="review-proofs">
                {listing.ownershipProofs.map((proof) => (
                  <li key={proof.id}>
                    <div className="review-proof-head">
                      <strong>{tSeller(`proofs.types.${proof.docType}` as "proofs.types.land_title")}</strong>
                      <span className={`status-badge proof-${proof.status}`}>{t(`proofStatus.${proof.status}` as "proofStatus.pending")}</span>
                    </div>
                    <span className="field-help">{date(proof.createdAt, true)}</span>
                    <div className="review-proof-actions">
                      <a className="pill pill-outline" href={proof.url} target="_blank" rel="noreferrer noopener">
                        {t("openProof")}
                      </a>
                      {proof.status === "pending" && (
                        <>
                          <button type="button" className="pill pill-outline" disabled={proofBusy === proof.id} onClick={() => reviewProof(proof.id, "approve")}>
                            {t("acceptProof")}
                          </button>
                          <button type="button" className="pill pill-outline" disabled={proofBusy === proof.id} onClick={() => reviewProof(proof.id, "reject")}>
                            {t("rejectProof")}
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </EditorSection>
        </aside>
      </div>
    </div>
  );
}

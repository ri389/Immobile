"use client";

import {
  detectContactDetails,
  formatPriceXof,
  LANDMARK_MAX,
  LISTING_DESCRIPTION_MAX,
  LISTING_DESCRIPTION_MIN,
  LISTING_TITLE_MAX,
  LISTING_TITLE_MIN,
  PROPERTY_CONDITIONS,
  type ListingDraftInput,
  type Locale,
  type MediaDto,
  type SellerListing,
} from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { fetchReference, sellerApi, type Labeled, type SellerProfile } from "@/lib/seller-api";
import {
  AreaIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  KeyIcon,
  ListIcon,
  MapIcon,
  PencilIcon,
  PinIcon,
  ShieldCheckIcon,
  SignpostIcon,
  SparkleIcon,
  TagIcon,
  WarningIcon,
} from "../icons";
import { LocationPicker, ZonePicker } from "./location-picker";
import { EditorSection, EditorSteps, LISTING_STEPS, OptionPills, TransactionChoice, TypeChoice, type ListingStep, type PropertyType } from "./new-listing";
import { PhotoManager } from "./photo-manager";
import { clearedFor, NUMBER_SETTINGS, profileOf } from "./property-profile";
import { ProofManager } from "./proof-manager";
import { SellerGate } from "./seller-gate";

const STEPS = LISTING_STEPS;
type Step = ListingStep;
/** Étape où se corrige chaque champ manquant renvoyé par l'API. */
const STEP_OF: Record<string, Step> = {
  zoneId: "location",
  location: "location",
  landmark: "location",
  title: "details",
  description: "details",
  surfaceM2: "details",
  landSurfaceM2: "details",
  priceXof: "price",
  rentPeriod: "price",
  photos: "photos",
};
const AUTOSAVE_MS = 900;
const MIN_PHOTOS = 3;

type SaveState = { kind: "idle" | "saving" | "saved" } | { kind: "error"; code: string };

/** Valeur d'un champ numérique : vide = effacé (null). */
const toNumber = (value: string) => (value.trim() === "" ? null : Number(value));

function Editor({ listingId, profile }: { listingId: string; profile: SellerProfile }) {
  const t = useTranslations("Seller");
  const tEditor = useTranslations("Seller.editor");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const searchParams = useSearchParams();
  const [listing, setListing] = useState<SellerListing | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [types, setTypes] = useState<PropertyType[]>([]);
  const [amenities, setAmenities] = useState<Labeled[]>([]);
  const [fields, setFields] = useState<ListingDraftInput>({});
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [submitState, setSubmitState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; code: string; detail?: string }>({ kind: "idle" });
  const pending = useRef<ListingDraftInput>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stepParam = Number(searchParams.get("etape") ?? "1");
  const requestedStep: Step = STEPS[Math.min(Math.max(stepParam, 1), STEPS.length) - 1]!;

  useEffect(() => {
    let active = true;
    void Promise.all([sellerApi.listing(listingId), fetchReference()]).then(([result, reference]) => {
      if (!active) return;
      setTypes(reference.types);
      setAmenities(reference.amenities);
      if (!result.ok) return setNotFound(true);
      setListing(result.data);
      setFields(fieldsOf(result.data));
    });
    return () => {
      active = false;
    };
  }, [listingId]);

  /** Envoie les modifications en attente (sauvegarde automatique du brouillon). */
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const changes = pending.current;
    if (Object.keys(changes).length === 0) return true;
    pending.current = {};
    setSave({ kind: "saving" });
    const result = await sellerApi.update(listingId, changes);
    if (result.ok) {
      setListing(result.data);
      setSave({ kind: "saved" });
      return true;
    }
    // On garde les changements refusés pour un nouvel essai après correction.
    pending.current = { ...changes, ...pending.current };
    setSave({ kind: "error", code: result.code ?? (result.status === 0 ? "network" : "generic") });
    return false;
  }, [listingId]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function patch(changes: ListingDraftInput) {
    setFields((current) => ({ ...current, ...changes }));
    // Prix et repère vidés : rien à envoyer (l'API exige une valeur) ; la soumission les signalera.
    const toSend = { ...changes };
    if ("priceXof" in toSend && (toSend.priceXof === null || toSend.priceXof === undefined)) delete toSend.priceXof;
    if ("landmark" in toSend && !toSend.landmark?.trim()) delete toSend.landmark;
    if (Object.keys(toSend).length === 0) return;
    pending.current = { ...pending.current, ...toSend };
    setSave({ kind: "idle" });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
  }

  async function goTo(target: Step) {
    // La périodicité affichée par défaut (« par mois ») n'est enregistrée qu'ici si rien n'a été choisi.
    if ((fields.transaction ?? listing?.transaction) === "rent" && !fields.rentPeriod) patch({ rentPeriod: "month" });
    await flush();
    router.replace(`/vendeur/annonces/${listingId}?etape=${STEPS.indexOf(target) + 1}`, { scroll: true });
  }

  async function submit() {
    if (!(await flush())) return;
    setSubmitState({ kind: "sending" });
    const result = await sellerApi.submit(listingId);
    if (result.ok) {
      setListing(result.data);
      setSubmitState({ kind: "idle" });
      return;
    }
    const detail = result.body?.found ? (result.body.found as string[]).map((kind) => t(`contactKinds.${kind}` as "contactKinds.phone")).join(", ") : undefined;
    setSubmitState({ kind: "error", code: result.code ?? "generic", detail });
    if (result.code === "listing_incomplete") {
      const reloaded = await sellerApi.listing(listingId);
      if (reloaded.ok) setListing(reloaded.data);
    }
  }

  if (notFound) {
    return (
      <div className="seller-status">
        <p>{tEditor("notFound")}</p>
        <Link className="btn btn-outline" href="/vendeur">
          {t("backToDashboard")}
        </Link>
      </div>
    );
  }
  if (!listing) return <p className="seller-status">{t("loading")}</p>;

  const category = types.find((type) => type.code === (fields.typeCode ?? listing.typeCode))?.category ?? listing.category;
  const fieldsProfile = profileOf(fields.typeCode ?? listing.typeCode, category);
  const sizeGroup = (["residential", "commercial", "office", "land"].includes(category) ? category : "residential") as "residential";
  const shownAmenities = fieldsProfile.amenities ? amenities.filter((amenity) => fieldsProfile.amenities!.includes(amenity.code)) : amenities;
  const isRent = (fields.transaction ?? listing.transaction) === "rent";
  const isDraft = listing.status === "draft" || listing.status === "refused";
  const isLive = listing.status === "published" || listing.status === "under_offer";
  const missingSteps = new Set(listing.missing.map((field) => STEP_OF[field]).filter((name): name is Step => Boolean(name)));
  // Un brouillon neuf a tout à remplir : on ne signale une étape qu'une fois dépassée,
  // ou partout après une soumission échouée ou un refus.
  const text = `${fields.title ?? ""}\n${fields.description ?? ""}`;
  const contacts = detectContactDetails(text);
  const flagAll = listing.status === "refused" || submitState.kind === "error";

  /** Ce qui manque pour quitter une étape (mêmes règles que l'API à la soumission). */
  const gapsOf = (name: Step): string[] => {
    const gaps: string[] = [];
    if (name === "type") {
      if (!fields.transaction) gaps.push("transaction");
      if (!fields.typeCode) gaps.push("typeCode");
    } else if (name === "location") {
      if (!listing.zonePath.at(-1)) gaps.push("zoneId");
      if (!fields.location) gaps.push("location");
      if (!fields.landmark?.trim()) gaps.push("landmark");
    } else if (name === "details") {
      const title = (fields.title ?? "").trim().length;
      if (title < LISTING_TITLE_MIN || title > LISTING_TITLE_MAX) gaps.push("title");
      if ((fields.description ?? "").trim().length < LISTING_DESCRIPTION_MIN) gaps.push("description");
      if (category === "land" ? !fields.landSurfaceM2 && !fields.surfaceM2 : !fields.surfaceM2) gaps.push(category === "land" ? "landSurfaceM2" : "surfaceM2");
      if (contacts.length > 0) gaps.push("contacts");
    } else if (name === "price") {
      if (!fields.priceXof) gaps.push("priceXof");
    } else if (name === "photos") {
      if (listing.media.filter((item) => item.kind === "photo").length < MIN_PHOTOS) gaps.push("photos");
    }
    return gaps;
  };
  const firstIncomplete = STEPS.findIndex((name) => gapsOf(name).length > 0);
  const lastReachable = firstIncomplete === -1 ? STEPS.length - 1 : firstIncomplete;
  // Une adresse qui saute des étapes incomplètes ramène à la première d'entre elles.
  const step: Step = STEPS[Math.min(STEPS.indexOf(requestedStep), lastReachable)]!;
  const currentGaps = gapsOf(step);
  const flaggedSteps = new Set([...missingSteps].filter((name) => flagAll || STEPS.indexOf(name) < STEPS.indexOf(step)));
  const passed = (name: Step) => STEPS.indexOf(name) < STEPS.indexOf(step);
  const completeSteps = new Set(STEPS.filter((name) => name !== "summary" && !missingSteps.has(name) && (flagAll || passed(name))));
  const numberField = (key: keyof ListingDraftInput, label: string, options: { min?: number; max?: number; step?: number; suffix?: string; help?: string; placeholder?: string } = {}) => (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="field-input">
        <input
          type="number"
          inputMode="numeric"
          min={options.min ?? 0}
          max={options.max}
          step={options.step ?? 1}
          placeholder={options.placeholder}
          value={(fields[key] as number | null | undefined) ?? ""}
          onChange={(event) => patch({ [key]: toNumber(event.target.value) } as ListingDraftInput)}
        />
        {options.suffix && <span className="field-suffix">{options.suffix}</span>}
      </span>
      {options.help && <span className="field-help">{options.help}</span>}
    </label>
  );

  return (
    <div className="editor">
      <div className="editor-head">
        <Link href="/vendeur" className="link-button">
          {t("backToDashboard")}
        </Link>
        <span className={`status-badge status-${listing.status}`}>{t(`status.${listing.status}`)}</span>
        <span className={`save-state save-${save.kind}`} role="status" aria-live="polite">
          {save.kind === "saving" && tEditor("saving")}
          {save.kind === "saved" && tEditor("saved")}
          {save.kind === "error" && tEditor(`saveErrors.${["contact_details_forbidden", "invalid_title", "invalid_description", "network"].includes(save.code) ? save.code : "generic"}` as "saveErrors.generic")}
        </span>
      </div>
      {listing.status === "refused" && listing.refusalReason && (
        <p className="notice notice-warning">
          <WarningIcon />
          <span>
            <strong>{t("refusalReason")}</strong> {listing.refusalReason}
          </span>
        </p>
      )}
      {isLive && (
        <p className="notice notice-soft">
          <WarningIcon />
          <span>{tEditor("liveWarning")}</span>
        </p>
      )}

      <EditorSteps current={step} missing={flaggedSteps} complete={completeSteps} reachable={(name) => STEPS.indexOf(name) <= lastReachable} onSelect={goTo} />

      <section className="account-card editor-card">
        <header className="editor-card-head">
          <h2 className="serif">{tEditor(`steps.${step}`)}</h2>
          <p>{tEditor(`intros.${step}`)}</p>
        </header>

        {step === "type" && (
          <>
            <h3 className="editor-subtitle">{tEditor("transaction")}</h3>
            <TransactionChoice value={fields.transaction ?? null} onChange={(transaction) => patch({ transaction })} disabled={!isDraft} />
            {!isDraft && <p className="field-help">{tEditor("transactionLocked")}</p>}
            <h3 className="editor-subtitle">{tEditor("propertyType")}</h3>
            <TypeChoice
              types={types}
              value={fields.typeCode ?? null}
              onChange={(typeCode) => {
                const nextCategory = types.find((type) => type.code === typeCode)?.category ?? category;
                patch({ typeCode, ...clearedFor(profileOf(typeCode, nextCategory), fields.amenities ?? []) });
              }}
            />
          </>
        )}

        {step === "location" && (
          <>
            <EditorSection icon={<PinIcon size={18} />} title={tEditor("sections.zone")} hint={tEditor("zoneHelp")}>
              <ZonePicker
                value={listing.zonePath.at(-1) ?? null}
                onChange={(zone) => {
                  setListing({ ...listing, zonePath: [zone], zone });
                  patch({ zoneId: zone.id });
                }}
              />
            </EditorSection>
            <EditorSection icon={<MapIcon size={18} />} title={tEditor("sections.map")} hint={tEditor("sections.mapHint")}>
              <LocationPicker value={fields.location ?? null} onChange={(location) => patch({ location })} />
            </EditorSection>
            <EditorSection icon={<SignpostIcon size={18} />} title={tEditor("sections.landmark")} hint={tEditor("landmarkHelp")}>
              <label className="field">
                <span className="visually-hidden">{tEditor("landmark")}</span>
                <textarea
                  className="textarea"
                  rows={2}
                  maxLength={LANDMARK_MAX}
                  value={fields.landmark ?? ""}
                  placeholder={tEditor("landmarkPlaceholder")}
                  onChange={(event) => patch({ landmark: event.target.value })}
                />
              </label>
            </EditorSection>
          </>
        )}

        {step === "details" && (
          <>
            <EditorSection icon={<PencilIcon size={18} />} title={tEditor("sections.text")} hint={tEditor("sections.textHint")}>
              <label className="field">
                <span className="field-label">{tEditor("title")}</span>
                <span className="field-input">
                  <input value={fields.title ?? ""} maxLength={LISTING_TITLE_MAX} onChange={(event) => patch({ title: event.target.value })} placeholder={tEditor("titlePlaceholder")} />
                </span>
                <span className={`field-help${(fields.title ?? "").trim().length < LISTING_TITLE_MIN ? " is-warn" : ""}`}>
                  {tEditor("titleCount", { count: (fields.title ?? "").trim().length, min: LISTING_TITLE_MIN, max: LISTING_TITLE_MAX })}
                </span>
              </label>
              <label className="field">
                <span className="field-label">{tEditor("description")}</span>
                <textarea
                  className="textarea"
                  rows={7}
                  maxLength={LISTING_DESCRIPTION_MAX}
                  value={fields.description ?? ""}
                  placeholder={tEditor("descriptionPlaceholder")}
                  onChange={(event) => patch({ description: event.target.value })}
                />
                <span className={`field-help${(fields.description ?? "").trim().length < LISTING_DESCRIPTION_MIN ? " is-warn" : ""}`}>
                  {tEditor("descriptionCount", { count: (fields.description ?? "").trim().length, min: LISTING_DESCRIPTION_MIN })}
                </span>
              </label>
              {contacts.length > 0 && (
                <p className="notice notice-warning" role="alert">
                  <WarningIcon />
                  <span>{tEditor("contactWarning", { kinds: contacts.map((kind) => t(`contactKinds.${kind}`)).join(", ") })}</span>
                </p>
              )}
            </EditorSection>

            <EditorSection icon={<AreaIcon size={18} />} title={tEditor(`sizeTitles.${sizeGroup}`)} hint={tEditor(`sizeHints.${sizeGroup}`)}>
              <div className="form-grid">
                {fieldsProfile.numbers.map((spec) =>
                  numberField(spec.key, tEditor(`labels.${spec.label}`), {
                    ...NUMBER_SETTINGS[spec.key],
                    placeholder: tEditor(`placeholders.${spec.label}`),
                    help: spec.key === "floor" ? tEditor("floorHelp") : spec.optional ? tEditor("optional") : undefined,
                  }),
                )}
              </div>
            </EditorSection>

            {(fieldsProfile.condition || fieldsProfile.furnished) && (
              <EditorSection
                icon={<SparkleIcon size={18} />}
                title={tEditor(`stateTitles.${!fieldsProfile.furnished ? "only" : fieldsProfile.furnished === "furnished" ? "withFurniture" : "withEquipment"}`)}
              >
                {fieldsProfile.condition && (
                  <OptionPills
                    label={tEditor("condition")}
                    clearable
                    value={fields.condition ?? null}
                    options={PROPERTY_CONDITIONS.map((condition) => ({ value: condition, label: tEditor(`conditions.${condition}`) }))}
                    onChange={(condition) => patch({ condition })}
                  />
                )}
                {fieldsProfile.furnished && (
                  <OptionPills
                    label={tEditor(`labels.${fieldsProfile.furnished}` as "labels.furnished")}
                    clearable
                    value={fields.isFurnished === null || fields.isFurnished === undefined ? null : fields.isFurnished ? "true" : "false"}
                    options={[
                      { value: "true", label: tEditor("yes") },
                      { value: "false", label: tEditor("no") },
                    ]}
                    onChange={(furnished) => patch({ isFurnished: furnished === null ? null : furnished === "true" })}
                  />
                )}
              </EditorSection>
            )}

            <EditorSection icon={<ListIcon size={18} />} title={tEditor("sections.amenities")} hint={tEditor("sections.amenitiesHint")}>
              <div className="type-pills" role="group" aria-label={tEditor("amenities")}>
                {shownAmenities.map((amenity) => {
                  const checked = (fields.amenities ?? []).includes(amenity.code);
                  return (
                    <button
                      key={amenity.code}
                      type="button"
                      className="type-pill"
                      aria-pressed={checked}
                      onClick={() =>
                        patch({
                          amenities: checked ? (fields.amenities ?? []).filter((code) => code !== amenity.code) : [...(fields.amenities ?? []), amenity.code],
                        })
                      }
                    >
                      {checked && <CheckIcon size={15} />}
                      {locale === "en" ? amenity.labelEn : amenity.labelFr}
                    </button>
                  );
                })}
              </div>
            </EditorSection>
          </>
        )}

        {step === "price" && (
          <>
            <EditorSection icon={<TagIcon size={18} />} title={tEditor("sections.price")} hint={tEditor("priceHelp")}>
              <div className="price-row">
                {numberField("priceXof", isRent ? tEditor("rent") : tEditor("salePrice"), {
                  placeholder: isRent ? tEditor("placeholders.rent") : tEditor("placeholders.salePrice"),
                  min: 1,
                  suffix: "FCFA",
                  help: fields.priceXof ? formatPriceXof(fields.priceXof, locale) : undefined,
                })}
                {isRent && (
                  <OptionPills
                    label={tEditor("rentPeriod")}
                    value={fields.rentPeriod ?? "month"}
                    options={[
                      { value: "month", label: tEditor("perMonth") },
                      { value: "year", label: tEditor("perYear") },
                    ]}
                    onChange={(rentPeriod) => rentPeriod && patch({ rentPeriod })}
                  />
                )}
              </div>
              <label className="switch-row">
                <input type="checkbox" role="switch" checked={fields.negotiable ?? false} onChange={(event) => patch({ negotiable: event.target.checked })} />
                <span className="switch-track" aria-hidden="true" />
                <span className="switch-text">
                  <strong>{tEditor("negotiable")}</strong>
                  <span>{tEditor("negotiableHint")}</span>
                </span>
              </label>
            </EditorSection>
            <EditorSection icon={<KeyIcon size={18} />} title={tEditor("sections.terms")} hint={isRent ? tEditor("sections.termsHintRent") : tEditor("sections.termsHintSale")}>
              <div className="form-grid">
                {isRent && numberField("advanceMonths", tEditor("advanceMonths"), { max: 36, suffix: tEditor("months"), placeholder: tEditor("placeholders.advanceMonths") })}
                {isRent && numberField("depositMonths", tEditor("depositMonths"), { max: 36, suffix: tEditor("months"), placeholder: tEditor("placeholders.depositMonths") })}
                {numberField("agencyFeeXof", tEditor("agencyFee"), { suffix: "FCFA", help: tEditor("agencyFeeHelp"), placeholder: tEditor("placeholders.agencyFee") })}
              </div>
            </EditorSection>
            <p className="notice notice-soft">
              <WarningIcon />
              <span>{tEditor("noPaymentReminder")}</span>
            </p>
          </>
        )}

        {step === "photos" && (
          <PhotoManager
            listingId={listingId}
            media={listing.media}
            minPhotos={MIN_PHOTOS}
            keepMinimum={!["draft", "refused"].includes(listing.status)}
            onChange={(media: MediaDto[]) => {
              setListing((current) => (current ? { ...current, media, photoCount: media.filter((m) => m.kind === "photo").length } : current));
              void sellerApi.listing(listingId).then((result) => result.ok && setListing(result.data));
            }}
          />
        )}

        {step === "proofs" && <ProofManager listingId={listingId} />}

        {step === "summary" && (
          <>
            <EditorSection icon={<ListIcon size={18} />} title={tEditor("sections.check")}>
              <ul className="step-checklist">
                {STEPS.filter((name) => name !== "summary").map((name) => {
                  const missingHere = listing.missing.filter((field) => STEP_OF[field] === name);
                  const state = missingHere.length > 0 ? "missing" : name === "proofs" ? "optional" : "complete";
                  return (
                    <li key={name} className={`step-check is-${state}`}>
                      <span className="step-check-dot">{state === "missing" ? "!" : state === "complete" ? <CheckIcon size={14} /> : null}</span>
                      <span className="step-check-text">
                        <strong>{tEditor(`steps.${name}`)}</strong>
                        <span>
                          {state === "missing"
                            ? tEditor("stepMissing", { items: missingHere.map((field) => tEditor(`missing.${field}` as "missing.title")).join(", ") })
                            : state === "optional"
                              ? tEditor("stepOptional")
                              : tEditor("stepComplete")}
                        </span>
                      </span>
                      <button type="button" className="link-button" onClick={() => goTo(name)}>
                        {tEditor("stepEdit")}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {listing.warnings.includes("duplicate_same_seller") && (
                <p className="notice notice-warning">
                  <WarningIcon />
                  <span>{tEditor("duplicateWarning")}</span>
                </p>
              )}
            </EditorSection>

            {listing.status === "pending" && <p className="form-status">{tEditor("pendingInfo")}</p>}
            {isLive && (
              <p className="form-status">
                {tEditor("publishedInfo")} <Link href={`/annonce/${listing.slug}`}>{tEditor("viewListing")}</Link>
              </p>
            )}

            {isDraft && (
              <EditorSection icon={<ShieldCheckIcon size={18} />} title={tEditor("sections.submit")}>
                <ul className="summary-points">
                  <li>{profile.verificationLevel >= 1 ? tEditor("reviewVerified") : tEditor("reviewFirst")}</li>
                  <li>{tEditor("reviewPrivacy")}</li>
                </ul>
                {submitState.kind === "error" && (
                  <p className="form-status form-status-error" role="alert">
                    {tEditor(
                      `submitErrors.${["listing_incomplete", "contact_details_forbidden", "listing_limit_reached", "active_listing_exists"].includes(submitState.code) ? submitState.code : "generic"}` as "submitErrors.generic",
                      { detail: submitState.detail ?? "", limit: profile.maxActiveListings },
                    )}
                  </p>
                )}
                <div className="editor-submit">
                  {listing.missing.length > 0 && <span className="editor-nav-hint">{tEditor("submitErrors.listing_incomplete")}</span>}
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={submitState.kind === "sending" || listing.missing.length > 0 || contacts.length > 0}
                    onClick={submit}
                  >
                    {submitState.kind === "sending" ? tEditor("submitting") : tEditor("submit")}
                    {submitState.kind !== "sending" && <ArrowRightIcon size={18} />}
                  </button>
                </div>
              </EditorSection>
            )}
          </>
        )}

        <div className="editor-nav">
          {STEPS.indexOf(step) > 0 ? (
            <button type="button" className="btn btn-outline" onClick={() => goTo(STEPS[STEPS.indexOf(step) - 1]!)}>
              <ArrowLeftIcon size={18} />
              {tEditor("previous")}
            </button>
          ) : (
            <span />
          )}
          {STEPS.indexOf(step) < STEPS.length - 1 && currentGaps.length > 0 && (
            <span className="editor-nav-hint editor-nav-blocked" role="status">
              {tEditor("nextBlocked", { items: currentGaps.map((gap) => tEditor(`missing.${gap}` as "missing.title")).join(", ") })}
            </span>
          )}
          {STEPS.indexOf(step) < STEPS.length - 1 && (
            <button type="button" className="btn btn-primary" disabled={currentGaps.length > 0} onClick={() => goTo(STEPS[STEPS.indexOf(step) + 1]!)}>
              {tEditor("next")}
              <ArrowRightIcon size={18} />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

/** Valeurs de départ des champs, depuis l'annonce enregistrée. */
function fieldsOf(listing: SellerListing): ListingDraftInput {
  return {
    transaction: listing.transaction,
    typeCode: listing.typeCode,
    location: listing.location ?? undefined,
    landmark: listing.landmark,
    surfaceM2: listing.surfaceM2,
    landSurfaceM2: listing.landSurfaceM2,
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    floor: listing.floor,
    yearBuilt: listing.yearBuilt,
    condition: listing.condition,
    isFurnished: listing.isFurnished,
    amenities: listing.amenities,
    title: listing.title,
    description: listing.description,
    priceXof: listing.priceXof || undefined,
    rentPeriod: listing.rentPeriod,
    advanceMonths: listing.advanceMonths,
    depositMonths: listing.depositMonths,
    agencyFeeXof: listing.agencyFeeXof,
    negotiable: listing.negotiable,
  };
}

/** Assistant de saisie d'une annonce (sections 7.5 et 7.6). */
export function ListingEditor({ listingId }: { listingId: string }) {
  return <SellerGate>{(profile) => <Editor listingId={listingId} profile={profile} />}</SellerGate>;
}

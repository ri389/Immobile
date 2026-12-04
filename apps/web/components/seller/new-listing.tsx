"use client";

import type { Locale } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "@/i18n/navigation";
import { fetchReference, sellerApi, type Labeled } from "@/lib/seller-api";
import { ArrowRightIcon, BuildingIcon, CheckIcon, HomeIcon, KeyIcon, LandIcon, StoreIcon, TagIcon } from "../icons";
import { SellerGate } from "./seller-gate";

export type PropertyType = Labeled & { category: string };

export const LISTING_STEPS = ["type", "location", "details", "price", "photos", "proofs", "summary"] as const;
export type ListingStep = (typeof LISTING_STEPS)[number];

const CATEGORY_ICONS: Record<string, (props: { size?: number }) => ReactNode> = {
  residential: HomeIcon,
  commercial: StoreIcon,
  office: BuildingIcon,
  land: LandIcon,
};

/**
 * Fil des étapes de l'assistant ; sans `onSelect`, les étapes suivantes restent inaccessibles.
 * `complete` : étapes terminées (coche) ; `missing` : étapes à compléter (point d'attention discret).
 */
export function EditorSteps({
  current,
  missing = new Set(),
  complete = new Set(),
  reachable,
  onSelect,
}: {
  current: ListingStep;
  missing?: Set<ListingStep>;
  complete?: Set<ListingStep>;
  /** Étapes accessibles depuis le fil ; par défaut, toutes si `onSelect` est fourni. */
  reachable?: (step: ListingStep) => boolean;
  onSelect?: (step: ListingStep) => void;
}) {
  const t = useTranslations("Seller.editor");
  return (
    <nav className="editor-steps" aria-label={t("stepsLabel")}>
      <ol>
        {LISTING_STEPS.map((name, index) => {
          const state = current === name ? "current" : missing.has(name) ? "missing" : complete.has(name) ? "done" : "todo";
          const locked = current !== name && (!onSelect || (reachable ? !reachable(name) : false));
          const note = locked && onSelect ? t("stepLocked") : state === "missing" ? t("stepToComplete") : state === "done" ? t("stepDone") : undefined;
          return (
            <li key={name}>
              <button
                type="button"
                className={`is-${state}`}
                aria-current={current === name ? "step" : undefined}
                disabled={locked}
                title={note}
                onClick={() => onSelect?.(name)}
              >
                <span className="step-dot">{state === "done" ? <CheckIcon size={13} /> : state === "missing" ? "!" : index + 1}</span>
                <span className="step-name">{t(`steps.${name}`)}</span>
                {note && <span className="visually-hidden">({note})</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Bloc encadré d'une étape : icône, question, aide, puis les champs. */
export function EditorSection({ icon, title, hint, children }: { icon: ReactNode; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="editor-section">
      <header className="editor-section-head">
        <span className="type-group-icon">{icon}</span>
        <div>
          <h3>{title}</h3>
          {hint && <p>{hint}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

/** Choix unique en pastilles ; un second clic sur la pastille choisie l'efface si `clearable`. */
export function OptionPills<T extends string>({
  label,
  options,
  value,
  onChange,
  clearable = false,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T | null) => void;
  clearable?: boolean;
}) {
  return (
    <div className="option-field">
      <span className="field-label">{label}</span>
      <div className="type-pills" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="type-pill"
            aria-pressed={value === option.value}
            onClick={() => onChange(value === option.value && clearable ? null : option.value)}
          >
            {value === option.value && <CheckIcon size={15} />}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Types de biens regroupés par catégorie (résidentiel, commercial, bureaux, terrain). */
export function TypeChoice({
  types,
  value,
  onChange,
}: {
  types: PropertyType[];
  value: string | null;
  onChange: (code: string) => void;
}) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const categories = [...new Set(types.map((type) => type.category))];
  return (
    <div className="type-choice">
      {categories.map((category) => {
        const CategoryIcon = CATEGORY_ICONS[category] ?? HomeIcon;
        return (
          <fieldset key={category} className="type-group">
            <legend className="type-group-label">
              <span className="type-group-icon">
                <CategoryIcon size={18} />
              </span>
              {t(`categories.${category}` as "categories.residential")}
            </legend>
            <div className="type-pills">
              {types
                .filter((type) => type.category === category)
                .map((type) => (
                  <button key={type.code} type="button" className="type-pill" aria-pressed={value === type.code} onClick={() => onChange(type.code)}>
                    {value === type.code && <CheckIcon size={15} />}
                    {locale === "en" ? type.labelEn : type.labelFr}
                  </button>
                ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

export function TransactionChoice({
  value,
  onChange,
  disabled = false,
}: {
  value: "rent" | "sale" | null;
  onChange: (value: "rent" | "sale") => void;
  disabled?: boolean;
}) {
  const t = useTranslations("Seller");
  return (
    <div className="transaction-choice" role="group" aria-label={t("editor.transaction")}>
      {(["rent", "sale"] as const).map((option) => {
        const OptionIcon = option === "rent" ? KeyIcon : TagIcon;
        return (
          <button key={option} type="button" className="transaction-card" aria-pressed={value === option} disabled={disabled} onClick={() => onChange(option)}>
            <span className="transaction-icon">
              <OptionIcon size={22} />
            </span>
            <span className="transaction-text">
              <strong>{t(`transactions.${option}`)}</strong>
              <span>{t(`editor.transactionHints.${option}`)}</span>
            </span>
            <span className="transaction-check">{value === option && <CheckIcon size={14} />}</span>
          </button>
        );
      })}
    </div>
  );
}

function NewListingForm() {
  const t = useTranslations("Seller");
  const router = useRouter();
  const [types, setTypes] = useState<PropertyType[]>([]);
  const [transaction, setTransaction] = useState<"rent" | "sale" | null>(null);
  const [typeCode, setTypeCode] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "error" | "limit">("idle");

  useEffect(() => {
    void fetchReference().then((reference) => setTypes(reference.types));
  }, []);

  async function create() {
    if (!transaction || !typeCode) return;
    setState("sending");
    const result = await sellerApi.create(transaction, typeCode);
    if (result.ok) router.replace(`/vendeur/annonces/${result.data.id}?etape=2`);
    else setState("error");
  }

  const ready = Boolean(transaction && typeCode);
  return (
    <div className="editor">
      <EditorSteps current="type" />
      <section className="account-card editor-card">
        <header className="editor-card-head">
          <h2 className="serif">{t("editor.steps.type")}</h2>
          <p>{t("editor.intros.type")}</p>
        </header>
        <h3 className="editor-subtitle">{t("editor.transaction")}</h3>
        <TransactionChoice value={transaction} onChange={setTransaction} />
        <h3 className="editor-subtitle">{t("editor.propertyType")}</h3>
        <TypeChoice types={types} value={typeCode} onChange={setTypeCode} />
        {state === "error" && (
          <p className="form-status form-status-error" role="alert">
            {t("errors.generic")}
          </p>
        )}
        <div className="editor-nav">
          <span className="editor-nav-hint">{!ready && t("editor.nextHint")}</span>
          <button type="button" className="btn btn-primary" disabled={!ready || state === "sending"} onClick={create}>
            {state === "sending" ? t("editor.creating") : t("editor.next")}
            {state !== "sending" && <ArrowRightIcon size={18} />}
          </button>
        </div>
      </section>
    </div>
  );
}

/** Étape 1 de l'assistant : le brouillon est créé dès le choix de la transaction et du type. */
export function NewListing() {
  return <SellerGate>{() => <NewListingForm />}</SellerGate>;
}

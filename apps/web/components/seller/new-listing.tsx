"use client";

import type { Locale } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { fetchReference, sellerApi, type Labeled } from "@/lib/seller-api";
import { SellerGate } from "./seller-gate";

export type PropertyType = Labeled & { category: string };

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
      {categories.map((category) => (
        <fieldset key={category}>
          <legend>{t(`categories.${category}` as "categories.residential")}</legend>
          <div className="choice-grid">
            {types
              .filter((type) => type.category === category)
              .map((type) => (
                <button key={type.code} type="button" className="choice" aria-pressed={value === type.code} onClick={() => onChange(type.code)}>
                  {locale === "en" ? type.labelEn : type.labelFr}
                </button>
              ))}
          </div>
        </fieldset>
      ))}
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
    <div className="choice-grid choice-grid-2" role="group" aria-label={t("editor.transaction")}>
      {(["rent", "sale"] as const).map((option) => (
        <button key={option} type="button" className="choice choice-lg" aria-pressed={value === option} disabled={disabled} onClick={() => onChange(option)}>
          {t(`transactions.${option}`)}
        </button>
      ))}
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

  return (
    <section className="account-card">
      <h2 className="serif">{t("editor.steps.type")}</h2>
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
        <span />
        <button type="button" className="btn btn-primary" disabled={!transaction || !typeCode || state === "sending"} onClick={create}>
          {state === "sending" ? t("editor.creating") : t("editor.next")}
        </button>
      </div>
    </section>
  );
}

/** Étape 1 de l'assistant : le brouillon est créé dès le choix de la transaction et du type. */
export function NewListing() {
  return <SellerGate>{() => <NewListingForm />}</SellerGate>;
}

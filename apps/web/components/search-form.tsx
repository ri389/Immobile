"use client";

import type { ListingSearch } from "@immobile/shared";
import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import { SEARCHABLE_PROPERTY_TYPES } from "@/lib/demo-listings";

export function SearchForm({ initial }: { initial?: Partial<ListingSearch> }) {
  const router = useRouter();
  const t = useTranslations("SearchForm");
  const tTypes = useTranslations("PropertyTypes");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const query: Record<string, string> = {};
    for (const key of ["transaction", "zone", "type", "maxPrice"]) {
      const value = String(values.get(key) ?? "").trim();
      if (value) query[key] = value;
    }
    router.push({ pathname: "/recherche", query });
  }

  return (
    <form className="search-form" onSubmit={handleSubmit}>
      <label className="field field-transaction">
        <span>{t("transactionLabel")}</span>
        <select name="transaction" defaultValue={initial?.transaction ?? "rent"} aria-label={t("transactionAria")}>
          <option value="rent">{t("rent")}</option>
          <option value="sale">{t("buy")}</option>
        </select>
      </label>
      <label className="field field-zone">
        <span>{t("where")}</span>
        <input name="zone" defaultValue={initial?.zone ?? ""} placeholder={t("wherePlaceholder")} />
      </label>
      <label className="field field-type">
        <span>{t("propertyType")}</span>
        <select name="type" defaultValue={initial?.type ?? ""}>
          <option value="">{t("allTypes")}</option>
          {SEARCHABLE_PROPERTY_TYPES.map((code) => (
            <option key={code} value={code}>
              {tTypes(code)}
            </option>
          ))}
        </select>
      </label>
      <label className="field field-budget">
        <span>{t("maxBudget")}</span>
        <input
          name="maxPrice"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={initial?.maxPrice ?? ""}
          placeholder={t("anyBudget")}
        />
      </label>
      <button className="search-submit" type="submit">
        <span className="search-icon" aria-hidden="true" />
        <span>{t("submit")}</span>
      </button>
    </form>
  );
}

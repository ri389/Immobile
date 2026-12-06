"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import type { FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import { SearchIcon } from "./icons";

/** Barre de recherche compacte (Où ? · Je souhaite · Budget max.) de la page résultats. */
export function SearchForm({
  initial,
  withTransaction = true,
}: {
  initial?: { zone?: string; transaction?: string; maxPrice?: number };
  /** Sur la page de résultats, les pastilles Louer / Acheter s'en chargent déjà. */
  withTransaction?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("SearchForm");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    // Les filtres déjà choisis (type, chambres, vérifiés, tri) sont conservés.
    const query: Record<string, string> = Object.fromEntries(searchParams.entries());
    delete query.page;
    for (const key of ["zone", "transaction", "maxPrice"]) {
      // Un champ absent du formulaire (transaction sur la page de résultats) garde sa valeur.
      if (!values.has(key)) continue;
      const value = String(values.get(key) ?? "").replace(/\s/g, key === "maxPrice" ? "" : " ").trim();
      if (value) query[key] = value;
      else delete query[key];
    }
    router.push({ pathname: "/recherche", query });
  }

  return (
    <form className="search-bar" role="search" onSubmit={handleSubmit}>
      <label className="search-bar-field search-bar-zone">
        <span>{t("where")}</span>
        <input name="zone" defaultValue={initial?.zone ?? ""} placeholder={t("wherePlaceholder")} />
      </label>
      {withTransaction && (
        <>
          <span className="search-bar-sep hide-sm" aria-hidden="true" />
          <label className="search-bar-field hide-sm">
            <span>{t("transactionLabel")}</span>
            <select name="transaction" defaultValue={initial?.transaction ?? ""} aria-label={t("transactionAria")}>
              <option value="">—</option>
              <option value="rent">{t("rent")}</option>
              <option value="sale">{t("buy")}</option>
            </select>
          </label>
        </>
      )}
      <span className="search-bar-sep hide-sm" aria-hidden="true" />
      <label className="search-bar-field hide-sm">
        <span>{t("maxBudget")}</span>
        <input
          name="maxPrice"
          inputMode="numeric"
          pattern="[0-9 ]*"
          defaultValue={initial?.maxPrice ?? ""}
          placeholder={t("anyBudget")}
        />
      </label>
      <button className="search-bar-submit" type="submit" aria-label={t("submit")}>
        <SearchIcon />
      </button>
    </form>
  );
}

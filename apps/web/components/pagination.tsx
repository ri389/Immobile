"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZES = [10, 20, 50] as const;

/** Numéros à afficher : premier, dernier, voisins de la page courante ; « … » pour les trous. */
export function pageItems(current: number, count: number): (number | "gap")[] {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index + 1);
  const shown = new Set(
    [1, count, current - 1, current, current + 1].filter(
      (page) => page >= 1 && page <= count,
    ),
  );
  // Près d'un bord, on garde 5 numéros visibles pour une largeur stable.
  if (current <= 3) [2, 3, 4].forEach((page) => shown.add(page));
  if (current >= count - 2)
    [count - 3, count - 2, count - 1].forEach((page) => shown.add(page));
  const sorted = [...shown].sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1]! > 1) items.push("gap");
    items.push(page);
  });
  return items;
}

/**
 * Pied de liste : « Affichage de 1 à 20 sur 522 », nombre par page, puis Précédent, numéros, Suivant.
 * `query` : paramètres de l'URL à conserver (filtres), sans `page` ni `pageSize`.
 */
export function Pagination({
  pathname,
  query,
  page,
  pageSize,
  total,
}: {
  pathname: string;
  query: Record<string, string>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const t = useTranslations("Pagination");
  const locale = useLocale();
  const router = useRouter();
  if (total === 0) return null;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const number = (value: number) =>
    value.toLocaleString(locale === "en" ? "en-US" : "fr-FR");
  const hrefFor = (target: number, size = pageSize) => ({
    pathname,
    query: {
      ...query,
      ...(target > 1 ? { page: String(target) } : {}),
      ...(size !== DEFAULT_PAGE_SIZE ? { pageSize: String(size) } : {}),
    },
  });
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav className="pager" aria-label={t("label")}>
      <div className="pager-meta">
        <p className="pager-summary">
          {t("showing", {
            from: number(from),
            to: number(to),
            total: number(total),
          })}
        </p>
        <label className="pager-size">
          <span>{t("perPage")}</span>
          <select
            className="select-pill"
            value={pageSize}
            onChange={(event) =>
              router.push(hrefFor(1, Number(event.target.value)))
            }
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pageCount > 1 && (
        <div className="pager-nav">
          {page > 1 ? (
            <Link
              className="pager-btn"
              href={hrefFor(page - 1)}
              rel="prev"
              aria-label={t("previous")}
            >
              <ChevronLeftIcon size={16} />
              <span className="pager-btn-label">{t("previous")}</span>
            </Link>
          ) : (
            <span
              className="pager-btn is-disabled"
              aria-disabled="true"
              aria-label={t("previous")}
            >
              <ChevronLeftIcon size={16} />
              <span className="pager-btn-label">{t("previous")}</span>
            </span>
          )}
          <ol className="pager-pages">
            {pageItems(page, pageCount).map((item, index) =>
              item === "gap" ? (
                <li
                  key={`gap-${index}`}
                  className="pager-gap"
                  aria-hidden="true"
                >
                  …
                </li>
              ) : (
                <li key={item}>
                  {item === page ? (
                    <span
                      className="pager-page is-current"
                      aria-current="page"
                      aria-label={t("current", { page: item })}
                    >
                      {item}
                    </span>
                  ) : (
                    <Link
                      className="pager-page"
                      href={hrefFor(item)}
                      aria-label={t("page", { page: item })}
                    >
                      {item}
                    </Link>
                  )}
                </li>
              ),
            )}
          </ol>
          {page < pageCount ? (
            <Link
              className="pager-btn"
              href={hrefFor(page + 1)}
              rel="next"
              aria-label={t("next")}
            >
              <span className="pager-btn-label">{t("next")}</span>
              <ChevronRightIcon size={16} />
            </Link>
          ) : (
            <span
              className="pager-btn is-disabled"
              aria-disabled="true"
              aria-label={t("next")}
            >
              <span className="pager-btn-label">{t("next")}</span>
              <ChevronRightIcon size={16} />
            </span>
          )}
        </div>
      )}
    </nav>
  );
}

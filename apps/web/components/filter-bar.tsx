"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { toQuery } from "@/lib/search";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FilterOffIcon,
  ShieldCheckIcon,
} from "./icons";

/** Filtres rapides sous la barre de recherche ; tout est reflété dans l'URL (RG-REC-03). */
export function FilterBar({
  types,
}: {
  types: { code: string; label: string }[];
}) {
  const t = useTranslations("Search");
  const tForm = useTranslations("SearchForm");
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = Object.fromEntries(searchParams.entries());
  const transaction = current.transaction;
  const verified = current.verified === "1";

  const hrefWith = (overrides: Record<string, string | undefined>) => ({
    pathname: "/recherche" as const,
    query: toQuery(current, overrides),
  });
  const apply = (overrides: Record<string, string | undefined>) =>
    router.push(hrefWith(overrides));

  // Sur mobile, la rangée défile : fondu et chevron du côté où il reste des filtres cachés.
  const bar = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const node = bar.current;
    if (!node) return;
    const update = () =>
      setEdges({
        left: node.scrollLeft > 4,
        right: node.scrollLeft + node.clientWidth < node.scrollWidth - 4,
      });
    update();
    node.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => {
      node.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);
  const scroll = (direction: 1 | -1) =>
    bar.current?.scrollBy({
      left: direction * bar.current.clientWidth * 0.7,
      behavior: "smooth",
    });

  return (
    <div
      className={`filter-scroll${edges.left ? " can-left" : ""}${edges.right ? " can-right" : ""}`}
    >
      {edges.left && (
        <button
          type="button"
          className="filter-nudge filter-nudge-left"
          aria-label={t("previousFilters")}
          onClick={() => scroll(-1)}
        >
          <ChevronLeftIcon size={18} />
        </button>
      )}
      {edges.right && (
        <button
          type="button"
          className="filter-nudge filter-nudge-right"
          aria-label={t("moreFilters")}
          onClick={() => scroll(1)}
        >
          <ChevronRightIcon size={18} />
        </button>
      )}
      <div
        ref={bar}
        className="filter-bar"
        role="group"
        aria-label={t("filters")}
      >
        <div
          className="segmented"
          role="group"
          aria-label={tForm("transactionAria")}
        >
          <Link
            className="chip"
            aria-current={transaction === "rent" ? "true" : undefined}
            href={hrefWith({
              transaction: transaction === "rent" ? undefined : "rent",
            })}
          >
            {tForm("rent")}
          </Link>
          <Link
            className="chip"
            aria-current={transaction === "sale" ? "true" : undefined}
            href={hrefWith({
              transaction: transaction === "sale" ? undefined : "sale",
            })}
          >
            {tForm("buy")}
          </Link>
        </div>

        <label
          className={`chip chip-select${current.type ? " is-active" : ""}`}
        >
          <span className="visually-hidden">{tForm("propertyType")}</span>
          <select
            value={current.type ?? ""}
            onChange={(event) =>
              apply({ type: event.target.value || undefined })
            }
          >
            <option value="">{t("allTypes")}</option>
            {types.map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label
          className={`chip chip-select${current.minBedrooms ? " is-active" : ""}`}
        >
          <span className="visually-hidden">{t("bedrooms")}</span>
          <select
            value={current.minBedrooms ?? ""}
            onChange={(event) =>
              apply({ minBedrooms: event.target.value || undefined })
            }
          >
            <option value="">{t("anyBedrooms")}</option>
            {[1, 2, 3, 4].map((count) => (
              <option key={count} value={count}>
                {t("minBedrooms", { count })}
              </option>
            ))}
          </select>
        </label>

        <Link
          className={`chip chip-verified${verified ? " is-active" : ""}`}
          aria-current={verified ? "true" : undefined}
          href={hrefWith({ verified: verified ? undefined : "1" })}
        >
          <ShieldCheckIcon size={16} />
          <span className="hide-sm">{t("verifiedSellers")}</span>
          <span className="show-sm">{t("verifiedShort")}</span>
        </Link>

        {Object.keys(current).length > 0 && (
          <Link
            className="chip-icon"
            href="/recherche"
            aria-label={t("clearFiltersHint")}
            data-tooltip={t("clearFiltersHint")}
          >
            <FilterOffIcon size={18} />
          </Link>
        )}
      </div>
    </div>
  );
}

export function SortSelect() {
  const t = useTranslations("Search");
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = Object.fromEntries(searchParams.entries());
  const sort = current.sort ?? "relevance";
  return (
    <label className="sort-select">
      <span className="hide-sm">{t("sortLabel")}</span>
      <select
        className="select-pill"
        value={sort}
        onChange={(event) =>
          router.push({
            pathname: "/recherche",
            query: toQuery(current, {
              sort:
                event.target.value === "relevance"
                  ? undefined
                  : event.target.value,
            }),
          })
        }
        aria-label={t("sortLabel")}
      >
        <option value="relevance">{t("sortRelevance")}</option>
        <option value="recent">{t("sortRecent")}</option>
        <option value="price_asc">{t("sortPriceAsc")}</option>
        <option value="price_desc">{t("sortPriceDesc")}</option>
      </select>
    </label>
  );
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname } from "@/i18n/navigation";

/** Bascule FR / EN en restant sur la même page et avec les mêmes filtres. */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const t = useTranslations("Header");
  const locale = useLocale();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const otherLocale = locale === "fr" ? "en" : "fr";
  const query = Object.fromEntries(searchParams.entries());

  return (
    <Link
      className={`lang-switch ${className}`.trim()}
      href={{ pathname, query }}
      locale={otherLocale}
      hrefLang={otherLocale}
      aria-label={t("switchLanguage")}
    >
      <b>{t("currentLocale")}</b>
      <span aria-hidden="true">|</span>
      {t("otherLocale")}
    </Link>
  );
}

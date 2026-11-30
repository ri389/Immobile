import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { Brand } from "./brand";
import { LanguageSwitcher } from "./language-switcher";

export function SiteHeader() {
  const t = useTranslations("Header");
  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <nav className="main-nav" aria-label={t("mainNav")}>
          <Link href="/recherche">{t("explore")}</Link>
          <Link href={{ pathname: "/", hash: "trust" }}>{t("promise")}</Link>
        </nav>
        <div className="header-actions">
          <Suspense>
            <LanguageSwitcher />
          </Suspense>
          <Link className="mobile-explore" href="/recherche">
            {t("exploreShort")}
          </Link>
        </div>
      </div>
    </header>
  );
}

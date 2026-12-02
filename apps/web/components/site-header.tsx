import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { Brand } from "./brand";
import { CloseIcon, MenuIcon } from "./icons";
import { LanguageSwitcher } from "./language-switcher";

/**
 * En-tête du site.
 * - `overlay` : posé sur la photo de l'accueil (verre dépoli, logo clair) ;
 * - `solid` : fond crème des autres pages.
 */
export function SiteHeader({ variant = "solid" }: { variant?: "overlay" | "solid" }) {
  const t = useTranslations("Header");
  const links = (
    <>
      <Link href={{ pathname: "/recherche", query: { transaction: "rent" } }}>{t("rent")}</Link>
      <Link href={{ pathname: "/recherche", query: { transaction: "sale" } }}>{t("buy")}</Link>
      <Link href={{ pathname: "/recherche", query: { type: "land" } }}>{t("land")}</Link>
      <Link href={{ pathname: "/", hash: "engagement" }}>{t("promise")}</Link>
      <Link href={{ pathname: "/", hash: "villes" }}>{t("districts")}</Link>
    </>
  );

  return (
    <header className={`site-header site-header--${variant}`}>
      <div className="wrap site-header-inner">
        <Brand tone={variant === "overlay" ? "light" : "dark"} />
        <nav className="main-nav" aria-label={t("mainNav")}>
          {links}
        </nav>
        <div className="header-actions">
          <Suspense>
            <LanguageSwitcher className="pill hide-sm" />
          </Suspense>
          <Link className="pill pill-login hide-sm" href="/connexion">
            {t("login")}
          </Link>
          <Link className="pill pill-accent hide-md" href={{ pathname: "/", hash: "proprietaires" }}>
            {t("publish")}
          </Link>
          <details className="mobile-menu">
            <summary className="pill pill-icon" aria-label={t("menu")}>
              <MenuIcon className="when-closed" />
              <CloseIcon className="when-open" />
            </summary>
            <div className="mobile-menu-panel">
              <nav aria-label={t("mainNav")}>{links}</nav>
              <div className="mobile-menu-actions">
                <Link className="btn btn-primary" href="/connexion">
                  {t("login")}
                </Link>
                <Suspense>
                  <LanguageSwitcher className="btn btn-outline" />
                </Suspense>
              </div>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

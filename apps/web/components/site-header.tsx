import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { AccountLinks, HeaderCta } from "./account-links";
import { Brand } from "./brand";
import { CloseIcon, MenuIcon } from "./icons";
import { LanguageSwitcher } from "./language-switcher";

/**
 * En-tête du site.
 * - `overlay` : posé sur la photo de l'accueil (verre dépoli, logo clair) ;
 * - `solid` : fond crème des autres pages.
 */
function NavLinks() {
  const t = useTranslations("Header");
  return (
    <>
      <Link href={{ pathname: "/recherche", query: { transaction: "rent" } }}>
        {t("rent")}
      </Link>
      <Link href={{ pathname: "/recherche", query: { transaction: "sale" } }}>
        {t("buy")}
      </Link>
      <Link href={{ pathname: "/recherche", query: { type: "land" } }}>
        {t("land")}
      </Link>
      <Link
        href={{ pathname: "/", query: { accueil: "" }, hash: "engagement" }}
      >
        {t("promise")}
      </Link>
      <Link href={{ pathname: "/", query: { accueil: "" }, hash: "villes" }}>
        {t("districts")}
      </Link>
    </>
  );
}

/** Menu « burger » des petits écrans : liens du site, compte et langue. */
export function MobileMenu() {
  const t = useTranslations("Header");
  return (
    <details className="mobile-menu">
      <summary className="pill pill-icon" aria-label={t("menu")}>
        <MenuIcon className="when-closed" />
        <CloseIcon className="when-open" />
      </summary>
      <div className="mobile-menu-panel">
        <nav aria-label={t("mainNav")}>
          <NavLinks />
        </nav>
        <div className="mobile-menu-actions">
          <AccountLinks variant="mobile" />
          <Suspense>
            <LanguageSwitcher className="btn btn-outline" />
          </Suspense>
        </div>
      </div>
    </details>
  );
}

export function SiteHeader({
  variant = "solid",
}: {
  variant?: "overlay" | "solid";
}) {
  const t = useTranslations("Header");
  return (
    <header className={`site-header site-header--${variant}`}>
      <div className="wrap site-header-inner">
        <Brand tone={variant === "overlay" ? "light" : "dark"} />
        <nav className="main-nav" aria-label={t("mainNav")}>
          <NavLinks />
        </nav>
        <div className="header-actions">
          <Suspense>
            <LanguageSwitcher className="pill hide-sm" />
          </Suspense>
          <AccountLinks variant="header" />
          <HeaderCta className="pill pill-accent hide-md" />
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}

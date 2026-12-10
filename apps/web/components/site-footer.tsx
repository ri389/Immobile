import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { Brand } from "./brand";
import { CookieSettingsLink } from "./cookie-banner";
import { LanguageSwitcher } from "./language-switcher";

export function SiteFooter() {
  const t = useTranslations("Footer");
  const tHeader = useTranslations("Header");
  return (
    <footer className="site-footer">
      <div className="wrap site-footer-top">
        <div className="site-footer-brand">
          <Brand />
          <p>{t("tagline")}</p>
        </div>
        <div className="site-footer-cols">
          <div>
            <strong>{t("explore")}</strong>
            <Link href={{ pathname: "/recherche", query: { transaction: "rent" } }}>{tHeader("rent")}</Link>
            <Link href={{ pathname: "/recherche", query: { transaction: "sale" } }}>{tHeader("buy")}</Link>
            <Link href={{ pathname: "/recherche", query: { type: "land" } }}>{tHeader("land")}</Link>
          </div>
          <div>
            <strong>{t("trust")}</strong>
            <Link href={{ pathname: "/", query: { accueil: "" }, hash: "engagement" }}>{t("sellerVerification")}</Link>
            <Link href={{ pathname: "/", query: { accueil: "" }, hash: "parcours" }}>{t("scamTips")}</Link>
            <Link href={{ pathname: "/contact", query: { sujet: "report" } }}>{t("report")}</Link>
          </div>
          <div>
            <strong>{t("company")}</strong>
            <Link href="/a-propos">{t("about")}</Link>
            <Link href="/contact">{t("contact")}</Link>
            <Link href="/cgu">{t("terms")}</Link>
            <Link href="/confidentialite">{t("privacy")}</Link>
            <CookieSettingsLink />
          </div>
        </div>
      </div>
      <div className="wrap site-footer-bottom">
        <span>{t("legal", { year: new Date().getFullYear() })}</span>
        <Suspense>
          <LanguageSwitcher className="pill pill-outline" />
        </Suspense>
      </div>
    </footer>
  );
}

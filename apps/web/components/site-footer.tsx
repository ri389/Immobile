import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Brand } from "./brand";
import { CookieSettingsLink } from "./cookie-banner";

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
            <span className="footer-soon">
              {t("report")}
              <small>{t("soon")}</small>
            </span>
          </div>
          <div>
            <strong>{t("company")}</strong>
            <span className="footer-soon">
              {t("about")}
              <small>{t("soon")}</small>
            </span>
            <span className="footer-soon">
              {t("contact")}
              <small>{t("soon")}</small>
            </span>
            <Link href="/cgu">{t("terms")}</Link>
            <Link href="/confidentialite">{t("privacy")}</Link>
            <CookieSettingsLink />
          </div>
        </div>
      </div>
      <div className="wrap site-footer-bottom">
        <span>{t("legal")}</span>
        <span>{t("photoCredit")}</span>
      </div>
    </footer>
  );
}

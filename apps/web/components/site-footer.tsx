import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Brand } from "./brand";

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
            <Link href={{ pathname: "/", hash: "engagement" }}>{t("sellerVerification")}</Link>
            <Link href={{ pathname: "/", hash: "parcours" }}>{t("scamTips")}</Link>
            <span className="footer-soon">{t("report")}</span>
          </div>
          <div>
            <strong>{t("company")}</strong>
            <span className="footer-soon">{t("about")}</span>
            <span className="footer-soon">{t("contact")}</span>
            <span className="footer-soon">{t("terms")}</span>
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

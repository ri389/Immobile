import { useTranslations } from "next-intl";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";

export default function NotFoundPage() {
  const t = useTranslations("NotFound");
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap not-found">
        <span className="kicker">404</span>
        <h1 className="serif display">{t("title")}</h1>
        <p>{t("text")}</p>
        <Link className="btn btn-primary" href="/">
          {t("back")}
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}

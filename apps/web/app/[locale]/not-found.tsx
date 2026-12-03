import { useTranslations } from "next-intl";
import { PageBanner } from "@/components/page-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";

export default function NotFoundPage() {
  const t = useTranslations("NotFound");
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap not-found">
        <PageBanner image="/photos/vue-aerienne.jpg" kicker="404" title={t("title")}>
          <p>{t("text")}</p>
        </PageBanner>
        <Link className="btn btn-primary" href="/">
          {t("back")}
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}

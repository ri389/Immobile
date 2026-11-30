import { useTranslations } from "next-intl";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";

export default function NotFoundPage() {
  const t = useTranslations("NotFound");
  return (
    <main>
      <SiteHeader />
      <section className="search-page-hero">
        <p className="section-kicker">404</p>
        <h1>{t("title")}</h1>
        <p>{t("text")}</p>
        <p>
          <Link className="text-link" href="/">
            {t("back")}
          </Link>
        </p>
      </section>
      <SiteFooter variant="compact" />
    </main>
  );
}

import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { ContactForm } from "@/components/contact-form";
import { CalendarIcon, ClockIcon, WarningIcon } from "@/components/icons";
import { PageBanner } from "@/components/page-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Contact" });
  return { title: t("metaTitle"), description: t("intro"), alternates: alternatesFor(locale, "/contact") };
}

/** Contact : formulaire et réponses rapides aux demandes les plus fréquentes. */
export default async function Page({ params }: PageProps<"/[locale]/contact">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Contact" });
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap contact-page">
        <PageBanner image="/photos/sejour.jpg" kicker={t("kicker")} title={t("title")}>
          <p>{t("intro")}</p>
        </PageBanner>
        <div className="contact-layout">
          <div className="contact-card">
            <Suspense>
              <ContactForm />
            </Suspense>
          </div>
          <aside className="contact-aside" aria-label={t("asideTitle")}>
            <h2>{t("asideTitle")}</h2>
            <div className="contact-tip contact-tip-warn">
              <WarningIcon />
              <div>
                <strong>{t("asideScamTitle")}</strong>
                <p>{t("asideScamText")}</p>
              </div>
            </div>
            <div className="contact-tip">
              <CalendarIcon />
              <div>
                <strong>{t("asideVisitsTitle")}</strong>
                <p>
                  {t("asideVisitsText")}{" "}
                  <Link className="inline-link" href="/mes-visites">
                    {t("asideVisitsLink")}
                  </Link>
                </p>
              </div>
            </div>
            <div className="contact-tip">
              <ClockIcon />
              <div>
                <strong>{t("asideDelayTitle")}</strong>
                <p>{t("asideDelayText")}</p>
              </div>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

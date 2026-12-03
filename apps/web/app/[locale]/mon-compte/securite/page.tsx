import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageBanner } from "@/components/page-banner";
import { DevicesPanel } from "@/components/devices-panel";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export async function generateMetadata({ params }: PageProps<"/[locale]/mon-compte/securite">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("securityTitle"), robots: { index: false, follow: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/mon-compte/securite">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Devices" });
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap account-page">
        <PageBanner image="/photos/sejour.jpg" kicker={t("kicker")} title={t("title")}>
          <p>{t("intro")}</p>
        </PageBanner>
        <section className="account-card" aria-labelledby="devices-title">
          <h2 id="devices-title" className="serif">
            {t("sectionTitle")}
          </h2>
          <DevicesPanel />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

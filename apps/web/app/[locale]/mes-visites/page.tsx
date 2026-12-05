import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageBanner } from "@/components/page-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { MyVisits } from "@/components/visits/my-visits";

export async function generateMetadata({ params }: PageProps<"/[locale]/mes-visites">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Visits.mine" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Mes demandes de visite (M10). */
export default async function Page({ params }: PageProps<"/[locale]/mes-visites">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Visits.mine" });
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap account-page">
        <PageBanner image="/photos/sejour.jpg" kicker={t("kicker")} title={t("title")}>
          <p>{t("intro")}</p>
        </PageBanner>
        <Suspense>
          <MyVisits />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

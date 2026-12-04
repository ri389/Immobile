import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { AdminGate } from "@/components/admin/admin-gate";
import { ModerationQueue } from "@/components/admin/moderation-queue";
import { PageBanner } from "@/components/page-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export async function generateMetadata({ params }: PageProps<"/[locale]/admin">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Admin" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Back-office (M15) : file de modération des annonces. */
export default async function Page({ params }: PageProps<"/[locale]/admin">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Admin" });
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap account-page admin-page">
        <PageBanner image="/photos/vue-aerienne.jpg" kicker={t("kicker")} title={t("title")}>
          <p>{t("intro")}</p>
        </PageBanner>
        <AdminGate>
          <Suspense>
            <ModerationQueue />
          </Suspense>
        </AdminGate>
      </main>
      <SiteFooter />
    </div>
  );
}

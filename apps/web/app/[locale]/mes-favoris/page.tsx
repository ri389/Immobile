import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { MyFavorites } from "@/components/my-favorites";
import { PageBanner } from "@/components/page-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getReference } from "@/lib/catalog";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/mes-favoris">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Favorites" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Mes favoris (M8). */
export default async function Page({
  params,
}: PageProps<"/[locale]/mes-favoris">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [t, reference] = await Promise.all([
    getTranslations({ locale, namespace: "Favorites" }),
    getReference(locale),
  ]);
  const typeLabels = Object.fromEntries(
    reference.types.map((type) => [type.code, type.label]),
  );
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap account-page">
        <PageBanner
          image="/photos/salon.jpg"
          kicker={t("kicker")}
          title={t("title")}
        >
          <p>{t("intro")}</p>
        </PageBanner>
        <Suspense>
          <MyFavorites typeLabels={typeLabels} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

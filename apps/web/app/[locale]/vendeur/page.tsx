import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { SellerDashboard } from "@/components/seller/seller-dashboard";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export async function generateMetadata({ params }: PageProps<"/[locale]/vendeur">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Seller" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Espace vendeur (VEN-01) : annonces, plafond, état de vérification. */
export default async function Page({ params }: PageProps<"/[locale]/vendeur">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Seller" });
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap account-page seller-page">
        <span className="kicker">{t("kicker")}</span>
        <h1 className="serif display">{t("title")}</h1>
        <Suspense>
          <SellerDashboard />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

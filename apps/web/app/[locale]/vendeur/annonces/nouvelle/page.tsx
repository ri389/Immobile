import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageBanner } from "@/components/page-banner";
import { NewListing } from "@/components/seller/new-listing";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export async function generateMetadata({ params }: PageProps<"/[locale]/vendeur/annonces/nouvelle">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Seller" });
  return { title: t("newListing"), robots: { index: false, follow: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/vendeur/annonces/nouvelle">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Seller" });
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap account-page seller-page">
        <PageBanner image="/photos/villa-jardin.jpg" kicker={t("kicker")} title={t("newListing")} />
        <NewListing />
      </main>
      <SiteFooter />
    </div>
  );
}

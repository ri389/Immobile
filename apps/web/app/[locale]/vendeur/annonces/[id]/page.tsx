import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBanner } from "@/components/page-banner";
import { ListingEditor } from "@/components/seller/listing-editor";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: PageProps<"/[locale]/vendeur/annonces/[id]">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Seller" });
  return { title: t("editor.pageTitle"), robots: { index: false, follow: false } };
}

/** Assistant de saisie et de modification d'une annonce (M5). */
export default async function Page({ params }: PageProps<"/[locale]/vendeur/annonces/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  if (!UUID.test(id)) notFound();
  const t = await getTranslations({ locale: locale as Locale, namespace: "Seller" });
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap account-page seller-page">
        <PageBanner image="/photos/salon.jpg" kicker={t("kicker")} title={t("editor.pageTitle")} />
        <Suspense>
          <ListingEditor listingId={id} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

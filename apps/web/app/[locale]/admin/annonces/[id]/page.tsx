import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { AdminGate } from "@/components/admin/admin-gate";
import { ModerationReview } from "@/components/admin/moderation-review";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: PageProps<"/[locale]/admin/annonces/[id]">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Admin" });
  return { title: t("reviewTitle"), robots: { index: false, follow: false } };
}

/** Back-office (M15) : examen d'une annonce et décision. */
export default async function Page({ params }: PageProps<"/[locale]/admin/annonces/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  if (!UUID.test(id)) notFound();
  const t = await getTranslations({ locale: locale as Locale, namespace: "Admin" });
  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap account-page admin-page">
        <span className="kicker">{t("kicker")}</span>
        <h1 className="serif display review-page-title">{t("reviewTitle")}</h1>
        <AdminGate>
          <ModerationReview listingId={id} />
        </AdminGate>
      </main>
      <SiteFooter />
    </div>
  );
}

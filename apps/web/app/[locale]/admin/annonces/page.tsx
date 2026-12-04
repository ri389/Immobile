import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { ModerationQueue } from "@/components/admin/moderation-queue";

export async function generateMetadata({ params }: PageProps<"/[locale]/admin/annonces">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Admin" });
  return { title: t("queueTitle"), robots: { index: false, follow: false } };
}

/** Back-office (M15) : file de modération des annonces. */
export default async function Page({ params }: PageProps<"/[locale]/admin/annonces">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Admin" });
  return (
    <>
      <header className="admin-page-head">
        <h1 className="serif">{t("queueTitle")}</h1>
        <p>{t("intro")}</p>
      </header>
      <Suspense>
        <ModerationQueue />
      </Suspense>
    </>
  );
}

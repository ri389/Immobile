import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LegalDocument } from "@/components/legal-document";
import { PRIVACY } from "@/lib/legal/privacy";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/confidentialite">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("privacyTitle"), alternates: alternatesFor(locale, "/confidentialite") };
}

export default async function Page({ params }: PageProps<"/[locale]/confidentialite">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  return <LegalDocument content={PRIVACY[locale]} locale={locale} image="/photos/porto-novo.jpg" />;
}

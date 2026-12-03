import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LegalDocument } from "@/components/legal-document";
import { TERMS } from "@/lib/legal/terms";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/cgu">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("termsTitle"), alternates: alternatesFor(locale, "/cgu") };
}

export default async function Page({ params }: PageProps<"/[locale]/cgu">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  return <LegalDocument content={TERMS[locale]} locale={locale} image="/photos/rue-maisons.jpg" />;
}

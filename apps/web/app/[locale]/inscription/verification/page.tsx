import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { VerifyEmailPanel } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/inscription/verification">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  // Page personnelle ouverte depuis un e-mail : non indexée, adresse canonique sans le jeton.
  return {
    title: t("verifyTitle"),
    alternates: alternatesFor(locale, "/inscription/verification"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/inscription/verification">) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale as Locale);
  const token = typeof query.token === "string" && query.token.length > 0 ? query.token : null;
  return (
    <AuthShell variant="register">
      <VerifyEmailPanel token={token} />
    </AuthShell>
  );
}

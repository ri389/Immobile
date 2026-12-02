import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ResetPasswordPanel } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/mot-de-passe-oublie/nouveau">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  // Page personnelle ouverte depuis un e-mail : non indexée, adresse canonique sans le jeton.
  return {
    title: t("resetTitle"),
    alternates: alternatesFor(locale, "/mot-de-passe-oublie/nouveau"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/mot-de-passe-oublie/nouveau">) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale as Locale);
  const token = typeof query.token === "string" && query.token.length > 0 ? query.token : null;
  return (
    <AuthShell variant="login">
      <ResetPasswordPanel token={token} />
    </AuthShell>
  );
}

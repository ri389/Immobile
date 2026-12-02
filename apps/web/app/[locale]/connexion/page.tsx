import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LoginForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/connexion">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("loginTitle"), alternates: alternatesFor(locale, "/connexion"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/connexion">) {
  setRequestLocale((await params).locale as Locale);
  return (
    <AuthShell variant="login">
      <LoginForm />
    </AuthShell>
  );
}

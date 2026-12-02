import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/mot-de-passe-oublie">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("forgotTitle"), alternates: alternatesFor(locale, "/mot-de-passe-oublie"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/mot-de-passe-oublie">) {
  setRequestLocale((await params).locale as Locale);
  return (
    <AuthShell variant="login">
      <ForgotPasswordForm />
    </AuthShell>
  );
}

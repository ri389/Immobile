import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { RegisterForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/inscription">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: t("registerTitle"), alternates: alternatesFor(locale, "/inscription"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/inscription">) {
  setRequestLocale((await params).locale as Locale);
  return (
    <AuthShell variant="register">
      <RegisterForm />
    </AuthShell>
  );
}

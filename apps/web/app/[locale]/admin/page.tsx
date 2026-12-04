import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AdminDashboard } from "@/components/admin/admin-dashboard";

export async function generateMetadata({ params }: PageProps<"/[locale]/admin">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "Admin" });
  return { title: t("dashboard.title"), robots: { index: false, follow: false } };
}

/** Back-office (M15) : tableau de bord. */
export default async function Page({ params }: PageProps<"/[locale]/admin">) {
  setRequestLocale((await params).locale as Locale);
  return <AdminDashboard />;
}

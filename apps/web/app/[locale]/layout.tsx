import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { CookieBanner } from "@/components/cookie-banner";
import { ScrollIndicator } from "@/components/scroll-indicator";
import { routing } from "@/i18n/routing";
import { alternatesFor, SITE_URL } from "@/lib/site";
import "../globals.css";

/** Charte « Terre de barre » : Fraunces pour les titres, Manrope pour le texte. */
const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-serif",
  display: "swap",
});
const manrope = Manrope({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const viewport: Viewport = {
  themeColor: "#C9471D",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Toute autre langue que fr ou en renvoie une page 404 (pas de contenu dupliqué). */
export const dynamicParams = false;

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t("title"), template: "%s | Immobile" },
    description: t("description"),
    alternates: alternatesFor(locale),
    openGraph: {
      siteName: "Immobile",
      locale: locale === "fr" ? "fr_BJ" : "en_US",
      type: "website",
    },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale} className={`${fraunces.variable} ${manrope.variable}`}>
      <body>
        <NextIntlClientProvider>
          {children}
          <CookieBanner />
        </NextIntlClientProvider>
        <ScrollIndicator />
      </body>
    </html>
  );
}

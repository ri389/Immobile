import type { Locale } from "@immobile/shared";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Image from "next/image";
import { HeaderCta } from "@/components/account-links";
import { CheckIcon, LockIcon, SearchIcon, ShieldCheckIcon } from "@/components/icons";
import { PageBanner } from "@/components/page-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { alternatesFor } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/a-propos">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "About" });
  return { title: t("metaTitle"), description: t("intro"), alternates: alternatesFor(locale, "/a-propos") };
}

/** À propos : mission, engagements, fonctionnement, appel vers la recherche et le contact. */
export default async function Page({ params }: PageProps<"/[locale]/a-propos">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "About" });

  const pillars = [
    { icon: <ShieldCheckIcon size={22} />, title: t("pillar1Title"), text: t("pillar1Text") },
    { icon: <SearchIcon size={22} />, title: t("pillar2Title"), text: t("pillar2Text") },
    { icon: <LockIcon size={22} />, title: t("pillar3Title"), text: t("pillar3Text") },
    { icon: <CheckIcon size={22} />, title: t("pillar4Title"), text: t("pillar4Text") },
  ];
  const steps = [
    { n: "01", title: t("step1Title"), text: t("step1Text") },
    { n: "02", title: t("step2Title"), text: t("step2Text") },
    { n: "03", title: t("step3Title"), text: t("step3Text") },
  ];

  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap about-page">
        <PageBanner image="/photos/rue-maisons.jpg" kicker={t("kicker")} title={t("title")}>
          <p>{t("intro")}</p>
        </PageBanner>

        <section className="about-mission">
          <div className="about-mission-text">
            <span className="kicker">{t("missionKicker")}</span>
            <h2 className="serif">{t("missionTitle")}</h2>
            <p>{t("missionText1")}</p>
            <p>{t("missionText2")}</p>
          </div>
          <div className="about-mission-photo">
            <Image src="/photos/maison-jardin.jpg" alt="" fill sizes="(max-width: 760px) 100vw, 40vw" />
          </div>
        </section>

        <section className="about-section" aria-labelledby="about-pillars">
          <h2 id="about-pillars" className="serif">
            {t("pillarsTitle")}
          </h2>
          <ul className="about-pillars">
            {pillars.map((pillar) => (
              <li key={pillar.title}>
                <span className="about-pillar-icon">{pillar.icon}</span>
                <strong>{pillar.title}</strong>
                <p>{pillar.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="about-section" aria-labelledby="about-how">
          <h2 id="about-how" className="serif">
            {t("howTitle")}
          </h2>
          <ol className="about-steps">
            {steps.map((step) => (
              <li key={step.n}>
                <span className="serif">{step.n}</span>
                <strong>{step.title}</strong>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="about-sellers">
          <div>
            <h2 className="serif">{t("sellersTitle")}</h2>
            <p>{t("sellersText")}</p>
          </div>
          <HeaderCta className="btn btn-primary" />
        </section>

        <section className="about-cta">
          <h2 className="serif">{t("ctaTitle")}</h2>
          <p>{t("ctaText")}</p>
          <div className="about-cta-actions">
            <Link className="btn btn-primary" href="/contact">
              {t("ctaContact")}
            </Link>
            <Link className="btn btn-outline" href="/recherche">
              {t("ctaBrowse")}
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

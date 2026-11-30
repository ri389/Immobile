import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { use } from "react";
import { ListingCard } from "@/components/listing-card";
import { SearchForm } from "@/components/search-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@immobile/shared";
import { demoListings } from "@/lib/demo-listings";

export default function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = use(params);
  setRequestLocale(locale as Locale);
  const t = useTranslations("Home");

  return (
    <main>
      <SiteHeader />
      <section className="hero-section">
        <div className="hero-glow hero-glow-one" />
        <div className="hero-glow hero-glow-two" />
        <div className="hero-content">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            {t("eyebrow")}
          </div>
          <h1>
            {t("titleLine1")}
            <br />
            {t.rich("titleLine2", { em: (chunks) => <em>{chunks}</em> })}
          </h1>
          <p className="hero-subtitle">{t("subtitle")}</p>
          <div className="hero-stat-row">
            <span>
              <b>01</b> {t("step1")}
            </span>
            <span>
              <b>02</b> {t("step2")}
            </span>
          </div>
        </div>
        <div className="hero-decoration" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-map-pin">
            <span />
          </div>
          <span className="hero-map-label label-one">Cotonou</span>
          <span className="hero-map-label label-two">Abomey-Calavi</span>
          <span className="hero-map-label label-three">Porto-Novo</span>
        </div>
        <div className="search-shell">
          <SearchForm />
        </div>
      </section>

      <section className="trust-strip" id="trust">
        <div className="trust-item">
          <span className="trust-icon trust-shield">✓</span>
          <span>
            <strong>{t("trust1Title")}</strong>
            <small>{t("trust1Text")}</small>
          </span>
        </div>
        <div className="trust-divider" />
        <div className="trust-item">
          <span className="trust-icon trust-pin">⌖</span>
          <span>
            <strong>{t("trust2Title")}</strong>
            <small>{t("trust2Text")}</small>
          </span>
        </div>
        <div className="trust-divider" />
        <div className="trust-item">
          <span className="trust-icon trust-chat">↗</span>
          <span>
            <strong>{t("trust3Title")}</strong>
            <small>{t("trust3Text")}</small>
          </span>
        </div>
      </section>

      <section className="featured-section">
        <div className="section-heading">
          <div>
            <p className="section-kicker">{t("featuredKicker")}</p>
            <h2>{t("featuredTitle")}</h2>
            <p className="section-description">{t("featuredText")}</p>
          </div>
          <Link className="text-link" href="/recherche">
            {t("seeAll")}
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <p className="demo-notice">
          <span aria-hidden="true">i</span>
          {t("demoNotice")}
        </p>
        <div className="listing-grid">
          {demoListings.slice(0, 3).map((listing) => (
            <ListingCard key={listing.slug} listing={listing} />
          ))}
        </div>
      </section>

      <section className="owner-band">
        <div className="owner-mark" aria-hidden="true">
          <span>⌂</span>
          <i />
        </div>
        <div>
          <p className="section-kicker">{t("ownerKicker")}</p>
          <h2>{t("ownerTitle")}</h2>
          <p>{t("ownerText")}</p>
        </div>
        <button type="button" className="owner-button" disabled>
          {t("comingSoon")}
          <span aria-hidden="true">↗</span>
        </button>
      </section>

      <SiteFooter />
    </main>
  );
}

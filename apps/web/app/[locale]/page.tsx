import type { Locale } from "@immobile/shared";
import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import Image, { getImageProps } from "next/image";
import { Suspense, use } from "react";
import { FeaturedCard } from "@/components/featured-card";
import { ArrowRightIcon, LockIcon, SearchIcon } from "@/components/icons";
import { SearchForm } from "@/components/search-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";
import { featuredListings } from "@/lib/catalog";

const CITIES = [
  { name: "Cotonou", hint: "cotonou" },
  { name: "Abomey-Calavi", hint: "calavi" },
  { name: "Porto-Novo", hint: "portoNovo" },
  { name: "Ouidah", hint: "ouidah" },
  { name: "Sèmè-Podji", hint: "seme" },
] as const;

/** Photo du héros : cadrage paysage sur desktop, portrait sur mobile (art direction). */
const heroCommon = { alt: "", sizes: "100vw" };
const {
  props: { srcSet: heroDesktop },
} = getImageProps({ ...heroCommon, src: "/photos/hero-villa.jpg", width: 2400, height: 1350 });
const {
  props: { srcSet: heroMobile, ...heroRest },
} = getImageProps({ ...heroCommon, src: "/photos/hero-mer-mobile.jpg", width: 624, height: 1350 });

export default function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = use(params);
  setRequestLocale(locale as Locale);
  const t = useTranslations("Home");
  const tHeader = useTranslations("Header");
  const tCities = useTranslations("Cities");
  const tSearch = useTranslations("SearchForm");
  const featured = use(featuredListings());

  const pillars = [
    { n: "I.", title: t("pillar1Title"), text: t("pillar1Text") },
    { n: "II.", title: t("pillar2Title"), text: t("pillar2Text") },
    { n: "III.", title: t("pillar3Title"), text: t("pillar3Text") },
  ];
  const steps = [
    { n: "01", title: t("step1Title"), text: t("step1Text") },
    { n: "02", title: t("step2Title"), text: t("step2Text") },
    { n: "03", title: t("step3Title"), text: t("step3Text") },
  ];

  return (
    <div className="home">
      {/* ============ Héros plein écran ============ */}
      <section className="hero">
        <div className="hero-media" aria-hidden="true">
          <picture>
            <source media="(min-width: 761px)" srcSet={heroDesktop} />
            <source media="(max-width: 760px)" srcSet={heroMobile} />
            {/* eslint-disable-next-line jsx-a11y/alt-text -- alt="" vient de heroRest (image décorative) */}
            <img className="hero-img" {...heroRest} fetchPriority="high" />
          </picture>
        </div>
        <div className="hero-shade" aria-hidden="true" />
        <SiteHeader variant="overlay" />

        <main className="wrap hero-content">
          <span className="hero-eyebrow up d1">
            <span aria-hidden="true" />
            {t("eyebrow")}
          </span>
          <h1 className="serif hero-title">
            <span className="line">
              <span className="d2">{t("titleLine1")}</span>
            </span>
            <span className="line">
              <span className="d3">
                <em>{t("titleLine2")}</em>
              </span>
            </span>
          </h1>
          <p className="hero-subtitle up d4">
            <span className="hide-sm">{t("subtitle")}</span>
            <span className="show-sm">{t("subtitleShort")}</span>
          </p>
          <div className="hero-cta up d5">
            {/* Ordinateur : la recherche directement dans le héros, comme sur mobile. */}
            <div className="hero-searchbar hide-sm">
              <Suspense>
                <SearchForm />
              </Suspense>
            </div>
            <p className="hero-trust-desktop hide-sm">
              <LockIcon size={16} />
              {t("heroTrust")}
            </p>
            {/* Mobile : accès direct à la recherche, comme sur la maquette PWA. */}
            <Link className="hero-search show-sm" href="/recherche">
              <span>
                <small>{tSearch("location")}</small>
                <strong>{tSearch("wherePlaceholder")}</strong>
              </span>
              <span className="hero-search-btn">
                <SearchIcon />
              </span>
            </Link>
            <div className="hero-quick show-sm">
              <Link className="glass" href={{ pathname: "/recherche", query: { transaction: "rent" } }}>
                {tHeader("rent")}
              </Link>
              <Link className="glass" href={{ pathname: "/recherche", query: { transaction: "sale" } }}>
                {tHeader("buy")}
              </Link>
              <Link className="glass" href={{ pathname: "/recherche", query: { type: "land" } }}>
                {tHeader("land")}
              </Link>
            </div>
            <p className="hero-trust show-sm">
              <LockIcon size={16} />
              {t("mobileTrust")}
            </p>
          </div>
        </main>
      </section>

      {/* ============ Engagement ============ */}
      <section id="engagement" className="wrap home-section engagement">
        <div className="reveal engagement-title">
          <span className="kicker">{t("engagementKicker")}</span>
          <h2 className="serif display">
            {t("engagementTitle1")}
            <br />
            <em>{t("engagementTitle2")}</em>
          </h2>
        </div>
        <p className="reveal engagement-text">{t("engagementText")}</p>
      </section>
      <section className="wrap pillars" aria-label={t("engagementKicker")}>
        {pillars.map((pillar) => (
          <div className="pillar reveal" key={pillar.n}>
            <span className="serif pillar-n">{pillar.n}</span>
            <strong>{pillar.title}</strong>
            <p>{pillar.text}</p>
          </div>
        ))}
      </section>

      {/* ============ Sélection ============ */}
      <section className="home-section bordered">
        <div className="wrap selection">
          <div className="selection-head reveal">
            <div>
              <span className="kicker">{t("selectionKicker")}</span>
              <h2 className="serif display">
                {t("selectionTitle1")}
                <br />
                <em className="plain">{t("selectionTitle2")}</em>
              </h2>
            </div>
            <Link className="underline-link" href="/recherche">
              {t("seeAll")}
              <ArrowRightIcon />
            </Link>
          </div>
          <div className="featured-grid">
            {featured.map((listing) => (
              <FeaturedCard key={listing.id} listing={listing} />
            ))}
          </div>
          <p className="fine-print">{t("demoNotice")}</p>
        </div>
      </section>

      {/* ============ Comment ça marche ============ */}
      <section id="parcours" className="home-section bordered">
        <div className="wrap how">
          <div className="reveal how-intro">
            <span className="kicker">{t("howKicker")}</span>
            <h2 className="serif display">
              {t("howTitle1")}
              <br />
              <em>{t("howTitle2")}</em>
            </h2>
            <p>{t("howText")}</p>
          </div>
          <ol className="how-steps">
            {steps.map((step) => (
              <li className="reveal" key={step.n}>
                <span className="serif">{step.n}</span>
                <span>
                  <strong>{step.title}</strong>
                  <span>{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ============ Villes ============ */}
      <section id="villes" className="home-section bordered">
       <div className="wrap cities">
        <div className="reveal cities-intro">
          <span className="kicker">{t("citiesKicker")}</span>
          <h2 className="serif display">
            {t("citiesTitle1")}
            <br />
            <em>{t("citiesTitle2")}</em>
          </h2>
          <p>{t("citiesText")}</p>
          <Link className="underline-link" href="/recherche">
            {t("citiesCta")}
            <ArrowRightIcon />
          </Link>
        </div>
        <nav className="cities-list" aria-label={t("citiesKicker")}>
          {CITIES.map((city) => (
            <Link
              key={city.name}
              className="city reveal"
              href={{ pathname: "/recherche", query: { zone: city.name } }}
            >
              <span className="city-label">
                <span className="serif">{city.name}</span>
                <small>{tCities(city.hint)}</small>
              </span>
              <span className="city-arrow" aria-hidden="true">
                <ArrowRightIcon size={20} strokeWidth={1.8} />
              </span>
            </Link>
          ))}
          {/* La liste n'est pas exhaustive : la dernière ligne ouvre la recherche sur tout le Bénin. */}
          <Link className="city city-more reveal" href="/recherche">
            <span className="city-label">
              <span className="serif">{t("citiesMore")}</span>
              <small>{t("citiesMoreHint")}</small>
            </span>
            <span className="city-arrow" aria-hidden="true">
              <ArrowRightIcon size={20} strokeWidth={1.8} />
            </span>
          </Link>
        </nav>
       </div>
      </section>

      {/* ============ Propriétaires ============ */}
      <section id="proprietaires" className="wrap owners">
        <div className="owners-card reveal">
          <Image src="/photos/piscine-palmiers.jpg" alt="" fill sizes="(max-width: 1280px) 100vw, 1200px" />
          <div className="owners-shade" aria-hidden="true" />
          <div className="owners-content">
            <span className="kicker kicker-light">{t("ownerKicker")}</span>
            <h2 className="serif display">
              {t("ownerTitle1")}
              <br />
              <em>{t("ownerTitle2")}</em>
            </h2>
            <p>{t("ownerText")}</p>
            <Link className="btn-cta" href="/vendeur">
              {t("ownerCta")}
              <span className="btn-cta-dot">
                <ArrowRightIcon />
              </span>
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

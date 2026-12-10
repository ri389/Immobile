"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { onCookieSettingsRequested, openCookieSettings, saveConsent, useCookieConsent } from "@/lib/cookie-consent";

/**
 * Bandeau de consentement aux cookies facultatifs.
 * « Refuser » et « Accepter » ont exactement la même apparence et la même place :
 * refuser doit être aussi simple qu'accepter. Ne bloque pas la navigation.
 */
export function CookieBanner() {
  const t = useTranslations("Cookies");
  const consent = useCookieConsent();
  const [reopened, setReopened] = useState(false);
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);

  useEffect(
    () =>
      onCookieSettingsRequested(() => {
        setReopened(true);
        requestAnimationFrame(() => panelRef.current?.focus());
      }),
    [],
  );

  // Rendu serveur (undefined) : rien. Choix déjà fait et bandeau non rouvert : rien.
  if (consent === undefined || (consent !== null && !reopened)) return null;

  function choose(analytics: boolean) {
    saveConsent(analytics);
    setReopened(false);
  }

  return (
    <section
      ref={panelRef}
      className="choice-panel"
      role="region"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <div className="choice-panel-text">
        <h2 id={titleId} className="serif">
          {t("title")}
        </h2>
        <p>{t("text")}</p>
        <p>
          {t.rich("details", { link: (chunks) => <Link href="/confidentialite#cookies">{chunks}</Link> })}
        </p>
        {consent && (
          <p className="choice-panel-current" role="status">
            {consent.analytics ? t("currentAccepted") : t("currentRefused")}
          </p>
        )}
      </div>
      <div className="choice-panel-actions">
        <button type="button" className="btn choice-panel-btn" onClick={() => choose(false)}>
          {t("refuse")}
        </button>
        <button type="button" className="btn choice-panel-btn" onClick={() => choose(true)}>
          {t("accept")}
        </button>
      </div>
    </section>
  );
}

/** Lien du pied de page pour revenir sur son choix à tout moment. */
export function CookieSettingsLink() {
  const t = useTranslations("Cookies");
  return (
    <button type="button" className="footer-link-button" onClick={openCookieSettings}>
      {t("manage")}
    </button>
  );
}

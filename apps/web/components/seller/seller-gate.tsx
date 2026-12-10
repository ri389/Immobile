"use client";

import type { SellerType } from "@immobile/shared";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { sellerApi, type SellerProfile } from "@/lib/seller-api";
import { useSession } from "@/lib/session";
import { CheckIcon, ShieldCheckIcon } from "../icons";

type GateState =
  { kind: "loading" } | { kind: "error" } | { kind: "staff" } | { kind: "not-seller" } | { kind: "ready"; profile: SellerProfile };

const SELLER_TYPES: SellerType[] = ["individual", "agent", "agency", "developer"];

/**
 * Accès à l'espace vendeur : connexion obligatoire (retour ici ensuite), puis mode vendeur
 * (« Je veux publier des annonces », section 7.1 point 6). Rend `children` avec le profil vendeur.
 */
export function SellerGate({ children }: { children: (profile: SellerProfile, reload: () => void) => ReactNode }) {
  const t = useTranslations("Seller");
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<GateState>({ kind: "loading" });
  const [sellerType, setSellerType] = useState<SellerType>("individual");
  const [businessName, setBusinessName] = useState("");
  const [activating, setActivating] = useState(false);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (session.status === "anonymous") {
      router.replace({ pathname: "/connexion", query: { next: pathname } });
      return;
    }
    if (session.status !== "authenticated") return;
    let active = true;
    void sellerApi.profile().then((result) => {
      if (!active) return;
      if (result.ok) setState({ kind: "ready", profile: result.data });
      else setState(result.code === "staff_cannot_sell" ? { kind: "staff" } : result.status === 404 ? { kind: "not-seller" } : { kind: "error" });
    });
    return () => {
      active = false;
    };
  }, [session.status, router, pathname, version]);

  async function activate() {
    setActivating(true);
    setFailed(false);
    const professional = sellerType !== "individual";
    const result = await sellerApi.activate(
      sellerType,
      professional && businessName.trim() ? businessName.trim() : undefined,
    );
    setActivating(false);
    // En cas d'échec, le formulaire reste affiché avec un message sous le bouton.
    if (result.ok) setState({ kind: "ready", profile: result.data });
    else setFailed(true);
  }

  if (state.kind === "loading") return <p className="seller-status">{t("loading")}</p>;
  if (state.kind === "staff") {
    return (
      <div className="empty-state motif-houses" role="alert">
        <span className="empty-icon">
          <ShieldCheckIcon size={24} />
        </span>
        <h2>{t("staffTitle")}</h2>
        <p>{t("staffText")}</p>
        <Link className="btn btn-primary" href="/admin">
          {t("staffLink")}
        </Link>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="seller-status" role="alert">
        <p>{t("error")}</p>
        <button type="button" className="btn btn-outline" onClick={reload}>
          {t("retry")}
        </button>
      </div>
    );
  }
  if (state.kind === "not-seller") {
    const professional = sellerType !== "individual";
    return (
      <div className="seller-onboarding">
        <section className="seller-onboarding-pitch" aria-labelledby="seller-activate-title">
          <Image
            className="seller-onboarding-img"
            src="/photos/terrasse-cocotiers.jpg"
            alt=""
            fill
            sizes="(max-width: 900px) 100vw, 50vw"
            preload
          />
          {/* Dégradé sombre : le texte clair reste lisible quelle que soit la photo. */}
          <div className="seller-onboarding-shade" aria-hidden="true" />
          <div className="seller-onboarding-copy">
            <span className="seller-onboarding-icon" aria-hidden="true">
              <ShieldCheckIcon size={26} />
            </span>
            <h2 id="seller-activate-title" className="serif">
              {t("activate.title")}
            </h2>
            <p>{t("activate.text")}</p>
            <ul className="benefit-list">
              {(["point1", "point2", "point3"] as const).map((point) => (
                <li key={point}>
                  <span className="benefit-check" aria-hidden="true">
                    <CheckIcon size={16} />
                  </span>
                  <span>
                    <strong>{t(`activate.${point}Title`)}</strong>
                    {t(`activate.${point}`)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <form
          className="account-card seller-onboarding-form"
          onSubmit={(event) => {
            event.preventDefault();
            void activate();
          }}
        >
          <fieldset className="seller-type-choices">
            <legend className="field-label">{t("activate.sellerType")}</legend>
            {SELLER_TYPES.map((type) => (
              <label key={type} className="seller-type-card">
                <input
                  type="radio"
                  name="sellerType"
                  value={type}
                  checked={sellerType === type}
                  onChange={() => setSellerType(type)}
                />
                <span className="seller-type-text">
                  <strong>{t(`sellerTypes.${type}`)}</strong>
                  <span>{t(`activate.typeHelp.${type}`)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {professional && (
            <label className="field">
              <span className="field-label">{t("activate.businessName")}</span>
              <span className="field-input">
                <input
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                  maxLength={120}
                  autoComplete="organization"
                />
              </span>
              <span className="field-help">{t("activate.businessNameHelp")}</span>
            </label>
          )}
          {failed && (
            <p className="form-status form-status-error" role="alert">
              {t("activate.error")}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={activating} aria-busy={activating}>
            {activating ? t("activate.submitting") : t("activate.submit")}
          </button>
          <p className="seller-onboarding-note">{t("activate.free")}</p>
        </form>
      </div>
    );
  }
  return <>{children(state.profile, reload)}</>;
}

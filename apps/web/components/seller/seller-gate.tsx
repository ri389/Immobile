"use client";

import type { SellerType } from "@immobile/shared";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { sellerApi, type SellerProfile } from "@/lib/seller-api";
import { useSession } from "@/lib/session";
import { ShieldCheckIcon } from "../icons";

type GateState = { kind: "loading" } | { kind: "error" } | { kind: "not-seller" } | { kind: "ready"; profile: SellerProfile };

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
      else setState(result.status === 404 ? { kind: "not-seller" } : { kind: "error" });
    });
    return () => {
      active = false;
    };
  }, [session.status, router, pathname, version]);

  async function activate() {
    setActivating(true);
    const professional = sellerType !== "individual";
    const result = await sellerApi.activate(sellerType, professional && businessName.trim() ? businessName.trim() : undefined);
    setActivating(false);
    if (result.ok) setState({ kind: "ready", profile: result.data });
    else setState({ kind: "error" });
  }

  if (state.kind === "loading") return <p className="seller-status">{t("loading")}</p>;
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
    return (
      <section className="account-card seller-activate">
        <span className="auth-icon" aria-hidden="true">
          <ShieldCheckIcon size={28} />
        </span>
        <h2 className="serif">{t("activate.title")}</h2>
        <p>{t("activate.text")}</p>
        <ul className="seller-activate-list">
          <li>{t("activate.point1")}</li>
          <li>{t("activate.point2")}</li>
          <li>{t("activate.point3")}</li>
        </ul>
        <div className="field">
          <span className="field-label">{t("activate.sellerType")}</span>
          <div className="segmented-control seller-types" role="group" aria-label={t("activate.sellerType")}>
            {SELLER_TYPES.map((type) => (
              <button key={type} type="button" aria-pressed={sellerType === type} onClick={() => setSellerType(type)}>
                {t(`sellerTypes.${type}`)}
              </button>
            ))}
          </div>
        </div>
        {sellerType !== "individual" && (
          <label className="field">
            <span className="field-label">{t("activate.businessName")}</span>
            <span className="field-input">
              <input value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={120} />
            </span>
          </label>
        )}
        <button type="button" className="btn btn-primary" onClick={activate} disabled={activating}>
          {activating ? t("activate.submitting") : t("activate.submit")}
        </button>
      </section>
    );
  }
  return <>{children(state.profile, reload)}</>;
}

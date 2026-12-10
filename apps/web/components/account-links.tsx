"use client";

import { useTranslations } from "next-intl";
import type { VisitSummary } from "@immobile/shared";
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { MODERATION_ROLES } from "@/lib/moderation-api";
import { signOut, useSession } from "@/lib/session";
import { loadVisitSummary } from "@/lib/visits-api";

/**
 * Lien « Se connecter » ou menu du compte, selon la session.
 * Tant que la session n'est pas connue, le lien de connexion reste affiché (rendu serveur identique).
 */
export function AccountLinks({ variant }: { variant: "header" | "mobile" }) {
  const t = useTranslations("Header");
  const session = useSession();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [summary, setSummary] = useState<VisitSummary | null>(null);
  const userId = session.status === "authenticated" ? session.user.id : null;

  // Demandes de visite en attente : badge sur le menu du compte (M11, notification dans l'application).
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void loadVisitSummary(userId).then((value) => active && setSummary(value));
    return () => {
      active = false;
    };
  }, [userId]);

  async function handleSignOut() {
    setLeaving(true);
    await signOut();
    setLeaving(false);
    router.push("/");
  }

  if (session.status !== "authenticated") {
    return variant === "header" ? (
      <Link className="pill pill-login hide-sm" href="/connexion">
        {t("login")}
      </Link>
    ) : (
      <Link className="btn btn-primary" href="/connexion">
        {t("login")}
      </Link>
    );
  }

  const name = session.user.displayName;
  const staff = isStaff(session.user.roles);
  const sellerPending = summary?.sellerPending ?? 0;
  const clientToAnswer = summary?.clientToAnswer ?? 0;
  const total = sellerPending + clientToAnswer;
  const count = (value: number) =>
    value > 0 ? <span className="menu-count">{value}</span> : null;
  const sellerHref =
    sellerPending > 0 ? { pathname: "/vendeur", hash: "visites" } : "/vendeur";

  if (variant === "mobile") {
    return (
      <>
        <div className="mobile-account">
          <div className="mobile-account-head">
            <span className="avatar" aria-hidden="true">
              {initials(name)}
            </span>
            <span>
              <strong>{name}</strong>
              <small>{session.user.email}</small>
            </span>
          </div>
          {staff ? (
            <Link className="mobile-account-link" href="/admin">
              {t("backOffice")}
            </Link>
          ) : (
            <>
              <Link className="mobile-account-link" href={sellerHref}>
                {t("sellerSpace")}
                {count(sellerPending)}
              </Link>
              <Link className="mobile-account-link" href="/mes-visites">
                {t("myVisits")}
                {count(clientToAnswer)}
              </Link>
            </>
          )}
          <Link className="mobile-account-link" href="/mes-favoris">
            {t("favorites")}
          </Link>
          <Link className="mobile-account-link" href="/mon-compte/securite">
            {t("security")}
          </Link>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={handleSignOut}
          disabled={leaving}
        >
          {t("signOut")}
        </button>
      </>
    );
  }
  return (
    <details className="account-menu hide-sm">
      <summary
        className="pill pill-login"
        aria-label={t("accountOf", { name })}
      >
        <span className="avatar" aria-hidden="true">
          {initials(name)}
        </span>
        <span className="account-name">{name}</span>
        {total > 0 && (
          <span className="account-badge" aria-label={String(total)}>
            {total}
          </span>
        )}
      </summary>
      <div className="account-menu-panel">
        <p className="account-menu-email">{session.user.email}</p>
        {staff ? (
          <Link className="account-menu-link" href="/admin">
            {t("backOffice")}
          </Link>
        ) : (
          <>
            <Link className="account-menu-link" href={sellerHref}>
              {t("sellerSpace")}
              {count(sellerPending)}
            </Link>
            <Link className="account-menu-link" href="/mes-visites">
              {t("myVisits")}
              {count(clientToAnswer)}
            </Link>
          </>
        )}
        <Link className="account-menu-link" href="/mes-favoris">
          {t("favorites")}
        </Link>
        <Link className="account-menu-link" href="/mon-compte/securite">
          {t("security")}
        </Link>
        <button
          type="button"
          className="btn btn-outline btn-block"
          onClick={handleSignOut}
          disabled={leaving}
        >
          {t("signOut")}
        </button>
      </div>
    </details>
  );
}

/** Initiales pour l'avatar : « Rodrigue A. » → « RA », « Daril » → « D ». */
export function initials(name: string) {
  const words = name
    .replace(/[^\p{L}\s-]/gu, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

/** Comptes de l'équipe de modération : ils jugent les annonces et n'en publient pas. */
function isStaff(roles: string[]) {
  return roles.some((role) => MODERATION_ROLES.includes(role));
}

/** Bouton principal de l'en-tête : « Publier un bien », ou « Back-office » pour l'équipe de modération. */
export function HeaderCta({ className }: { className: string }) {
  const t = useTranslations("Header");
  const session = useSession();
  if (session.status === "authenticated" && isStaff(session.user.roles)) {
    return (
      <Link className={className} href="/admin">
        {t("backOffice")}
      </Link>
    );
  }
  return (
    <Link className={className} href="/vendeur">
      {t("publish")}
    </Link>
  );
}

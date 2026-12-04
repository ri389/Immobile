"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { MODERATION_ROLES } from "@/lib/moderation-api";
import { signOut, useSession } from "@/lib/session";
import { UserIcon } from "./icons";

/**
 * Lien « Se connecter » ou menu du compte, selon la session.
 * Tant que la session n'est pas connue, le lien de connexion reste affiché (rendu serveur identique).
 */
export function AccountLinks({ variant }: { variant: "header" | "mobile" }) {
  const t = useTranslations("Header");
  const session = useSession();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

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
  if (variant === "mobile") {
    return (
      <>
        {isStaff(session.user.roles) && (
          <Link className="btn btn-outline" href="/admin">
            {t("backOffice")}
          </Link>
        )}
        <Link className="btn btn-outline" href="/mon-compte/securite">
          {t("security")}
        </Link>
        <button type="button" className="btn btn-outline" onClick={handleSignOut} disabled={leaving}>
          {t("signOut")}
        </button>
      </>
    );
  }
  return (
    <details className="account-menu hide-sm">
      <summary className="pill pill-login" aria-label={t("accountOf", { name })}>
        <UserIcon />
        <span className="account-name">{name}</span>
      </summary>
      <div className="account-menu-panel">
        <p className="account-menu-email">{session.user.email}</p>
        {isStaff(session.user.roles) ? (
          <Link className="account-menu-link" href="/admin">
            {t("backOffice")}
          </Link>
        ) : (
          <Link className="account-menu-link" href="/vendeur">
            {t("sellerSpace")}
          </Link>
        )}
        <Link className="account-menu-link" href="/mon-compte/securite">
          {t("security")}
        </Link>
        <button type="button" className="btn btn-outline btn-block" onClick={handleSignOut} disabled={leaving}>
          {t("signOut")}
        </button>
      </div>
    </details>
  );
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

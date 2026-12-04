"use client";

import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { MODERATION_ROLES } from "@/lib/moderation-api";
import { useSession } from "@/lib/session";
import { LockIcon } from "../icons";

/** Accès au back-office : connexion obligatoire (retour ici ensuite), puis rôle de modération. */
export function AdminGate({ children }: { children: ReactNode }) {
  const t = useTranslations("Admin");
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (session.status === "anonymous") router.replace({ pathname: "/connexion", query: { next: pathname } });
  }, [session.status, router, pathname]);

  if (session.status !== "authenticated") return <p className="seller-status">{t("loading")}</p>;
  if (!session.user.roles.some((role) => MODERATION_ROLES.includes(role))) {
    return (
      <div className="empty-state" role="alert">
        <span className="empty-icon">
          <LockIcon size={24} />
        </span>
        <h2>{t("forbiddenTitle")}</h2>
        <p>{t("forbiddenText")}</p>
        <Link className="btn btn-outline" href="/">
          {t("backHome")}
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}

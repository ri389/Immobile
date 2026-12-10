"use client";

import { useTranslations } from "next-intl";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { MODERATION_ROLES } from "@/lib/moderation-api";
import { signOut, useSession } from "@/lib/session";
import { Brand } from "../brand";
import {
  ExternalIcon,
  FileIcon,
  FlagIcon,
  GridIcon,
  IdCardIcon,
  ListIcon,
  LockIcon,
  LogoutIcon,
  MenuIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "../icons";
import { LanguageSwitcher } from "../language-switcher";

type NavItem = { key: string; href?: string; icon: ReactNode; exact?: boolean };

/** Écrans du back-office (section 7.18) ; ceux sans `href` ne sont pas encore livrés. */
const NAV: { group: string; items: NavItem[] }[] = [
  { group: "overview", items: [{ key: "dashboard", href: "/admin", icon: <GridIcon size={18} />, exact: true }] },
  { group: "listings", items: [{ key: "moderation", href: "/admin/annonces", icon: <ShieldCheckIcon size={18} /> }] },
  {
    group: "accounts",
    items: [
      { key: "verifications", icon: <IdCardIcon size={18} /> },
      { key: "users", icon: <UsersIcon size={18} /> },
      { key: "reports", icon: <FlagIcon size={18} /> },
    ],
  },
  {
    group: "config",
    items: [
      { key: "reference", icon: <ListIcon size={18} /> },
      { key: "settings", icon: <SettingsIcon size={18} /> },
      { key: "audit", icon: <FileIcon size={18} /> },
    ],
  },
];

const ROLE_ORDER = ["superadmin", "admin", "moderator"] as const;

/**
 * Mise en page du back-office : barre latérale d'administration (et non l'en-tête du site public),
 * accès réservé à l'équipe de modération.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations("Admin");
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (session.status === "anonymous") router.replace({ pathname: "/connexion", query: { next: pathname } });
  }, [session.status, router, pathname]);

  if (session.status !== "authenticated") {
    return (
      <div className="admin-gate">
        <p className="seller-status">{t("loading")}</p>
      </div>
    );
  }
  if (!session.user.roles.some((role) => MODERATION_ROLES.includes(role))) {
    return (
      <div className="admin-gate">
        <div className="empty-state motif-houses" role="alert">
          <span className="empty-icon">
            <LockIcon size={24} />
          </span>
          <h2>{t("forbiddenTitle")}</h2>
          <p>{t("forbiddenText")}</p>
          <Link className="btn btn-outline" href="/">
            {t("backHome")}
          </Link>
        </div>
      </div>
    );
  }

  const role = ROLE_ORDER.find((code) => session.user.roles.includes(code)) ?? "moderator";
  const isActive = (item: NavItem) => (item.exact ? pathname === item.href : Boolean(item.href && pathname.startsWith(item.href)));

  async function handleSignOut() {
    setLeaving(true);
    await signOut();
    router.push("/");
  }

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar${menuOpen ? " is-open" : ""}`}>
        <div className="admin-sidebar-head">
          <Brand />
          <span className="admin-tag">{t("kicker")}</span>
          <button
            type="button"
            className="pill pill-icon admin-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="admin-nav"
            aria-label={t("nav.menu")}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MenuIcon />
          </button>
        </div>

        <div className="admin-sidebar-body" id="admin-nav">
          <nav className="admin-nav" aria-label={t("nav.label")}>
            {NAV.map((section) => (
              <div key={section.group} className="admin-nav-group">
                <span className="admin-nav-title">{t(`nav.groups.${section.group}` as "nav.groups.overview")}</span>
                <ul>
                  {section.items.map((item) => (
                    <li key={item.key}>
                      {item.href ? (
                        <Link
                          href={item.href}
                          className="admin-nav-link"
                          aria-current={isActive(item) ? "page" : undefined}
                          onClick={() => setMenuOpen(false)}
                        >
                          {item.icon}
                          <span>{t(`nav.${item.key}` as "nav.dashboard")}</span>
                        </Link>
                      ) : (
                        <span className="admin-nav-link is-soon" aria-disabled="true">
                          {item.icon}
                          <span>{t(`nav.${item.key}` as "nav.dashboard")}</span>
                          <span className="admin-soon">{t("nav.soon")}</span>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          <div className="admin-sidebar-foot">
            <Link href="/" className="admin-nav-link">
              <ExternalIcon size={18} />
              <span>{t("nav.viewSite")}</span>
            </Link>
            <Suspense>
              <LanguageSwitcher className="pill admin-lang" />
            </Suspense>
            <div className="admin-user">
              <span className="admin-avatar" aria-hidden="true">
                {session.user.displayName.slice(0, 1).toUpperCase()}
              </span>
              <span className="admin-user-text">
                <strong>{session.user.displayName}</strong>
                <span>{t(`nav.roles.${role}`)}</span>
              </span>
              <button type="button" className="admin-signout" onClick={handleSignOut} disabled={leaving} aria-label={t("nav.signOut")} title={t("nav.signOut")}>
                <LogoutIcon size={18} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      <main className="admin-main">{children}</main>
    </div>
  );
}

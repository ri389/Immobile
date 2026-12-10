import { useTranslations } from "next-intl";
import Image from "next/image";
import type { ReactNode } from "react";
import { Brand } from "./brand";
import { CheckIcon, ShieldCheckIcon } from "./icons";

/** Mise en page des écrans de compte : photo à gauche, formulaire à droite. */
export function AuthShell({
  children,
  variant = "login",
}: {
  children: ReactNode;
  variant?: "login" | "register";
}) {
  const t = useTranslations("AuthSide");
  const tAuth = useTranslations("Auth");
  const isRegister = variant === "register";
  return (
    <div className="auth">
      <aside className="auth-side">
        <Image
          className="auth-side-img"
          src={isRegister ? "/photos/maison-jardin.jpg" : "/photos/hero-villa.jpg"}
          alt=""
          fill
          sizes="50vw"
          preload
        />
        <div className="auth-side-shade" aria-hidden="true" />
        <Brand tone="light" />
        <div className="auth-side-copy">
          <span className="kicker kicker-light">{isRegister ? t("registerKicker") : t("kicker")}</span>
          <h2 className="serif">{isRegister ? t("registerTitle") : t("title")}</h2>
          <ul>
            {[t("point1"), t("point2"), t("point3")].map((point) => (
              <li key={point}>
                <span>
                  <CheckIcon size={14} />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <main className="auth-main motif-houses">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <div className="auth-panel">
          {children}
          <p className="notice notice-soft">
            <ShieldCheckIcon />
            <span>{tAuth("scamWarning")}</span>
          </p>
        </div>
      </main>
    </div>
  );
}

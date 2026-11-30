import { useTranslations } from "next-intl";
import { Brand } from "./brand";

export function SiteFooter({ variant = "full" }: { variant?: "full" | "compact" }) {
  const t = useTranslations("Footer");
  if (variant === "compact") {
    return (
      <footer className="site-footer">
        <span className="footer-location">ImmoBile · {t("location")}</span>
        <span>{t("preview")}</span>
      </footer>
    );
  }
  return (
    <footer className="site-footer">
      <Brand className="brand footer-brand" />
      <p>{t("tagline")}</p>
      <span className="footer-location">
        {t("location")} · {t("comingSoon")}
      </span>
    </footer>
  );
}

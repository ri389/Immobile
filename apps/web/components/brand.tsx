import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function Brand({ className = "brand" }: { className?: string }) {
  const t = useTranslations("Brand");
  return (
    <Link className={className} href="/" aria-label={t("homeLabel")}>
      <span className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>
        Immo<span className="brand-number">Bile</span>
      </span>
    </Link>
  );
}

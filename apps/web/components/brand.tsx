import { useTranslations } from "next-intl";
import Image from "next/image";
import { Link } from "@/i18n/navigation";

/**
 * Logo final « La Colonne » (Terre de barre). Le SVG garde une marge de 40 px
 * autour du dessin : la classe .brand-logo compense ce retrait à gauche.
 */
export function Brand({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  const t = useTranslations("Brand");
  return (
    <Link className={`brand ${className}`.trim()} href="/" aria-label={t("homeLabel")}>
      <Image
        className="brand-logo"
        src={tone === "light" ? "/brand/immobile-logo-inverse.svg" : "/brand/immobile-logo.svg"}
        alt="Immobile"
        width={928}
        height={180}
        unoptimized
        preload
      />
    </Link>
  );
}

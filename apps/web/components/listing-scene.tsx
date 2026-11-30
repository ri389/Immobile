import { useTranslations } from "next-intl";

/** Illustration CSS en attendant les vraies photos (M6). */
export function ListingScene({ scene, className = "" }: { scene: string; className?: string }) {
  const t = useTranslations("Listing");
  return (
    <div className={`${className} listing-scene ${scene}`.trim()} role="img" aria-label={t("demoIllustration")}>
      <span className="demo-chip">{t("demo")}</span>
      <span className="scene-sun" />
      <span className="scene-building scene-building-back" />
      <span className="scene-building scene-building-front" />
      <span className="scene-ground" />
      <span className="scene-caption">{t("illustration")}</span>
    </div>
  );
}

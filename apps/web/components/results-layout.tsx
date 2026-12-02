"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { ListIcon, MapIcon } from "./icons";

/** Liste + carte côte à côte ; sur mobile, un bouton flottant bascule entre les deux. */
export function ResultsLayout({ list, map }: { list: ReactNode; map: ReactNode }) {
  const t = useTranslations("Search");
  const [showMap, setShowMap] = useState(false);
  return (
    <div className={`results-layout${showMap ? " show-map" : ""}`}>
      <div className="results-list">{list}</div>
      <aside className="results-map" aria-label={t("showMap")}>
        {map}
      </aside>
      <button type="button" className="map-toggle" onClick={() => setShowMap((value) => !value)}>
        {showMap ? <ListIcon /> : <MapIcon />}
        {showMap ? t("showList") : t("showMap")}
      </button>
    </div>
  );
}

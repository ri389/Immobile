"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Locale } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { loadMapLibre, mapStyle, tilesAvailable } from "@/lib/map-style";

/** Carte en lecture seule avec la position exacte du bien (réservée à la modération). */
export function ReviewMap({ point }: { point: { lat: number; lng: number } }) {
  const t = useTranslations("Seller.editor");
  const locale = useLocale() as Locale;
  const container = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void tilesAvailable().then((ok) => active && setAvailable(ok));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!available || !container.current) return;
    let disposed = false;
    let map: import("maplibre-gl").Map | undefined;
    void loadMapLibre().then((maplibre) => {
      if (disposed || !container.current) return;
      map = new maplibre.Map({
        container: container.current,
        style: mapStyle(locale),
        center: [point.lng, point.lat],
        zoom: 16,
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      new maplibre.Marker({ color: "#c9471d" }).setLngLat([point.lng, point.lat]).addTo(map);
    });
    return () => {
      disposed = true;
      map?.remove();
    };
  }, [available, locale, point.lat, point.lng]);

  if (available === false) return <p className="notice notice-warning">{t("mapUnavailable")}</p>;
  return (
    <div className="location-map review-map">
      <div ref={container} className="map-canvas-live" />
    </div>
  );
}

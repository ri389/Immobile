"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Locale, PublicArea } from "@immobile/shared";
import { useLocale } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { loadMapLibre, mapStyle, prefersLightMap, tilesAvailable } from "@/lib/map-style";

/** Polygone approchant un cercle de `radius` mètres (64 côtés). */
function circle({ lat, lng }: { lat: number; lng: number }, radius: number): { type: "Polygon"; coordinates: [number, number][][] } {
  const points: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const angle = (i / 64) * 2 * Math.PI;
    points.push([
      lng + (radius * Math.sin(angle)) / (111_320 * Math.cos((lat * Math.PI) / 180)),
      lat + (radius * Math.cos(angle)) / 111_320,
    ]);
  }
  return { type: "Polygon", coordinates: [points] };
}

/**
 * Localisation de la fiche (RG-CON-02) : seule la zone approximative d'environ 300 m est
 * dessinée, jamais de point. Sans fond de carte ou en économie de données : l'illustration `fallback`.
 */
export function AreaMap({ area, fallback, children }: { area: PublicArea; fallback: ReactNode; children?: ReactNode }) {
  const locale = useLocale() as Locale;
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void tilesAvailable().then((ok) => active && setReady(ok && !prefersLightMap()));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !container.current) return;
    let map: import("maplibre-gl").Map | undefined;
    let disposed = false;
    void loadMapLibre().then((maplibre) => {
      if (disposed || !container.current) return;
      map = new maplibre.Map({
        container: container.current,
        style: mapStyle(locale),
        center: [area.center.lng, area.center.lat],
        zoom: 14.3,
        minZoom: 11,
        maxZoom: 16,
        // Dans une page qui défile : un geste à deux doigts (ou Ctrl + molette) pour bouger la carte.
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      map.on("load", () => {
        map!.addSource("area", { type: "geojson", data: { type: "Feature", geometry: circle(area.center, area.radiusMeters), properties: {} } });
        map!.addLayer({ id: "area-fill", type: "fill", source: "area", paint: { "fill-color": "#c9471d", "fill-opacity": 0.14 } });
        map!.addLayer({
          id: "area-line",
          type: "line",
          source: "area",
          paint: { "line-color": "#c9471d", "line-width": 2, "line-dasharray": [3, 3] },
        });
      });
    });
    return () => {
      disposed = true;
      map?.remove();
    };
  }, [ready, area, locale]);

  return (
    <div className="location-map">
      {ready ? <div ref={container} className="map-canvas-live" /> : fallback}
      {children}
    </div>
  );
}

"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { formatPriceXof, type ListingMapPoint, type Locale } from "@immobile/shared";
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { API_URL } from "@/lib/api";
import { shortPrice } from "@/lib/format";
import { BENIN_BOUNDS, loadMapLibre, mapStyle, prefersLightMap, tilesAvailable } from "@/lib/map-style";
import { CloseIcon, MapIcon, PinIcon } from "./icons";

type Phase = "checking" | "light" | "ready" | "unavailable";

/** Délai avant de mettre la liste à jour quand on déplace la carte (anti-rafale, M7). */
const MOVE_DEBOUNCE_MS = 700;
const AROUND_ME_RADIUS_KM = 3;

function parseBbox(value: string | null): [[number, number], [number, number]] | null {
  const parts = value?.split(",").map(Number);
  if (!parts || parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  return [
    [parts[0]!, parts[1]!],
    [parts[2]!, parts[3]!],
  ];
}

/**
 * Carte des résultats (M7) : épingles regroupées quand on dézoome, aperçu au clic, liste mise
 * à jour quand on déplace la carte, bouton « Autour de moi ». Les positions sont floutées par l'API.
 */
export function SearchMap({ filters }: { filters: Record<string, string> }) {
  const t = useTranslations("Map");
  const tListing = useTranslations("Listing");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const searchParams = useSearchParams();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const [phase, setPhase] = useState<Phase>("checking");
  const [points, setPoints] = useState<ListingMapPoint[]>([]);
  const [selected, setSelected] = useState<ListingMapPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const filtersKey = new URLSearchParams(filters).toString();
  const initialBbox = useRef(parseBbox(searchParams.get("bbox")));
  const searchRef = useRef(searchParams);
  useEffect(() => {
    searchRef.current = searchParams;
  }, [searchParams]);

  // Le fond de carte est-il disponible, et la connexion le permet-elle ?
  useEffect(() => {
    let active = true;
    void tilesAvailable().then((ok) => {
      if (active) setPhase(!ok ? "unavailable" : prefersLightMap() ? "light" : "ready");
    });
    return () => {
      active = false;
    };
  }, []);

  // Toutes les annonces des filtres (sans le rectangle de carte) : la carte montre aussi les alentours.
  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/listings/map?${filtersKey}`, { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : []))
      .then((data: ListingMapPoint[]) => active && setPoints(data))
      .catch(() => active && setPoints([]));
    return () => {
      active = false;
    };
  }, [filtersKey]);

  const syncMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getSource("listings") || !map.isSourceLoaded("listings")) return;
    const visible = new Map<string, ListingMapPoint>();
    for (const feature of map.querySourceFeatures("listings")) {
      const properties = feature.properties as (ListingMapPoint & { cluster?: boolean }) | undefined;
      if (properties && !properties.cluster && properties.id) visible.set(properties.id, properties);
    }
    void loadMapLibre().then((maplibre) => {
      for (const [id, marker] of markers.current) {
        if (!visible.has(id)) {
          marker.remove();
          markers.current.delete(id);
        }
      }
      for (const [id, point] of visible) {
        if (markers.current.has(id)) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "map-marker";
        button.textContent = shortPrice(point.priceXof, locale);
        button.setAttribute("aria-label", t("pin", { title: point.title, price: formatPriceXof(point.priceXof, locale) }));
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          setSelected(point);
        });
        markers.current.set(id, new maplibre.Marker({ element: button }).setLngLat([point.lng, point.lat]).addTo(map));
      }
    });
  }, [locale, t]);

  // Création de la carte.
  useEffect(() => {
    if (phase !== "ready" || !container.current) return;
    let disposed = false;
    let moveTimer: ReturnType<typeof setTimeout> | undefined;
    const markerStore = markers.current;
    void loadMapLibre().then((maplibre) => {
      if (disposed || !container.current) return;
      const map = new maplibre.Map({
        container: container.current,
        style: mapStyle(locale),
        bounds: initialBbox.current ?? BENIN_BOUNDS,
        maxBounds: [
          [-2, 4],
          [6.5, 14.5],
        ],
        attributionControl: { compact: true },
        cooperativeGestures: false,
      });
      mapRef.current = map;
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "bottom-right");
      map.on("error", (event) => {
        // Fond de carte illisible : on se replie sur la liste seule.
        if (String(event.error?.message ?? "").includes("pmtiles")) setPhase("unavailable");
      });
      map.on("load", () => {
        map.addSource("listings", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
          cluster: true,
          clusterRadius: 48,
          clusterMaxZoom: 15,
        });
        map.addLayer({
          id: "clusters",
          type: "circle",
          source: "listings",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "#c9471d",
            "circle-opacity": 0.92,
            "circle-radius": ["step", ["get", "point_count"], 18, 10, 24, 50, 30],
            "circle-stroke-width": 3,
            "circle-stroke-color": "#fff8f1",
          },
        });
        map.addLayer({
          id: "cluster-count",
          type: "symbol",
          source: "listings",
          filter: ["has", "point_count"],
          layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Medium"], "text-size": 13 },
          paint: { "text-color": "#ffffff" },
        });
        map.on("click", "clusters", async (event) => {
          const feature = event.features?.[0];
          if (!feature) return;
          const source = map.getSource("listings") as GeoJSONSource;
          const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id as number);
          map.easeTo({ center: (feature.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom });
        });
        map.on("mouseenter", "clusters", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "clusters", () => (map.getCanvas().style.cursor = ""));
        map.on("idle", syncMarkers);
        map.on("click", () => setSelected(null));
        // La source existe désormais : on relance l'effet qui y dépose les points déjà reçus.
        setPoints((current) => [...current]);
      });
      // Déplacement par l'utilisateur : la liste suit la carte, après un court délai.
      map.on("moveend", (event) => {
        if (!("originalEvent" in event) || !event.originalEvent) return;
        clearTimeout(moveTimer);
        moveTimer = setTimeout(() => {
          const b = map.getBounds();
          const bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((n) => n.toFixed(4)).join(",");
          const query = Object.fromEntries(searchRef.current.entries());
          delete query.page;
          router.replace({ pathname: "/recherche", query: { ...query, bbox } }, { scroll: false });
        }, MOVE_DEBOUNCE_MS);
      });
    });
    return () => {
      disposed = true;
      clearTimeout(moveTimer);
      for (const marker of markerStore.values()) marker.remove();
      markerStore.clear();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [phase, locale, router, syncMarkers]);

  // Données de la carte, et cadrage sur les résultats si l'URL ne fixe pas de rectangle.
  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource("listings") as GeoJSONSource | undefined;
    if (!map || !source) return;
    source.setData({
      type: "FeatureCollection",
      features: points.map((point) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [point.lng, point.lat] },
        properties: point,
      })),
    });
    if (!initialBbox.current && points.length) {
      void loadMapLibre().then((maplibre) => {
        const bounds = new maplibre.LngLatBounds();
        for (const point of points) bounds.extend([point.lng, point.lat]);
        map.fitBounds(bounds, { padding: 70, maxZoom: 14, duration: 0 });
      });
    }
  }, [points]);

  function aroundMe() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const query = Object.fromEntries(searchParams.entries());
        delete query.page;
        delete query.bbox;
        router.push({
          pathname: "/recherche",
          query: {
            ...query,
            lat: coords.latitude.toFixed(5),
            lng: coords.longitude.toFixed(5),
            radiusKm: String(AROUND_ME_RADIUS_KM),
            sort: "distance",
          },
        });
      },
      // Position refusée ou indisponible : la recherche par zone reste possible.
      () => setLocating(false),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  if (phase === "unavailable") {
    return (
      <div className="map map-fallback">
        <MapIcon size={28} />
        <p>{t("unavailable")}</p>
      </div>
    );
  }

  if (phase === "light" || phase === "checking") {
    return (
      <div className="map map-fallback">
        <MapIcon size={28} />
        {phase === "light" && (
          <>
            <p>{t("lightMode")}</p>
            <button type="button" className="btn btn-outline" onClick={() => setPhase("ready")}>
              {t("showMap")}
            </button>
          </>
        )}
      </div>
    );
  }

  const unit = (point: ListingMapPoint) =>
    point.transaction === "rent" ? (point.rentPeriod === "year" ? tListing("perYear") : tListing("perMonth")) : "";

  return (
    <div className="map">
      <div ref={container} className="map-canvas-live" aria-label={t("label")} role="region" />
      <span className="map-note" title={t("approximateLong")}>
        {t("approximate")}
      </span>
      <button type="button" className="map-around-me" onClick={aroundMe} disabled={locating}>
        <PinIcon size={16} />
        {locating ? t("locating") : t("aroundMe")}
      </button>
      {selected && (
        <div className="map-preview" style={{ left: 16 }}>
          <button type="button" className="map-preview-close" onClick={() => setSelected(null)} aria-label={t("close")}>
            <CloseIcon size={16} />
          </button>
          <Link href={`/annonce/${selected.slug}`}>
            <div className="map-preview-photo">
              {selected.thumbnail && (
                // eslint-disable-next-line @next/next/no-img-element -- miniature déjà optimisée par l'API.
                <img src={selected.thumbnail} alt="" loading="lazy" />
              )}
            </div>
            <div className="map-preview-body">
              <strong>
                {formatPriceXof(selected.priceXof, locale)} <small>{unit(selected)}</small>
              </strong>
              <span>{selected.title}</span>
            </div>
          </Link>
        </div>
      )}
    </div>
  );
}

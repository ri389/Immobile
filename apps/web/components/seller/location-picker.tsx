"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { BENIN_BOUNDS as SHARED_BOUNDS, type Locale, type Zone, type ZoneRef } from "@immobile/shared";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { loadMapLibre, mapStyle, tilesAvailable } from "@/lib/map-style";
import { searchZones } from "@/lib/seller-api";
import { PinIcon } from "../icons";

type Point = { lat: number; lng: number };

const COTONOU: Point = { lat: 6.3703, lng: 2.3912 };

/** RG-GEO-01 : la position doit être au Bénin (même contrôle que l'API). */
export function insideBenin({ lat, lng }: Point) {
  return lat >= SHARED_BOUNDS.minLat && lat <= SHARED_BOUNDS.maxLat && lng >= SHARED_BOUNDS.minLng && lng <= SHARED_BOUNDS.maxLng;
}

/** Recherche d'une zone avec suggestions (commune, arrondissement, quartier). */
export function ZonePicker({ value, onChange }: { value: ZoneRef | null; onChange: (zone: Zone) => void }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Zone[]>([]);
  const name = (zone: { nameFr: string; nameEn: string }) => (locale === "en" ? zone.nameEn : zone.nameFr);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      void searchZones(q).then((zones) => active && setSuggestions(zones));
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const visible = query.trim().length >= 2 ? suggestions : [];

  return (
    <div className="zone-picker">
      <label className="field">
        <span className="field-label">{t("editor.zone")}</span>
        <span className="field-input">
          <PinIcon />
          <input
            role="combobox"
            aria-expanded={open && visible.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            value={open ? query : value ? name(value) : query}
            placeholder={t("editor.zonePlaceholder")}
            onFocus={() => {
              setOpen(true);
              setQuery("");
            }}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onChange={(event) => setQuery(event.target.value)}
          />
        </span>
        <span className="field-help">{t("editor.zoneHelp")}</span>
      </label>
      {open && visible.length > 0 && (
        <ul id={listId} role="listbox" className="zone-suggestions">
          {visible.map((zone) => (
            <li key={zone.id} role="option" aria-selected={value?.id === zone.id}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(zone);
                  setOpen(false);
                  setQuery("");
                }}
              >
                <strong>{name(zone)}</strong>
                <span>{t(`levels.zone.${zone.level}` as "levels.zone.commune")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Épingle sur la carte (M7) : clic ou glisser, ou position GPS actuelle. La position exacte reste
 * privée : le public ne voit qu'un cercle d'environ 300 m.
 */
export function LocationPicker({ value, onChange }: { value: Point | null; onChange: (point: Point) => void }) {
  const t = useTranslations("Seller");
  const locale = useLocale() as Locale;
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const initial = useRef(value);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [gps, setGps] = useState<"idle" | "locating" | "denied" | "outside">("idle");

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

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
    void loadMapLibre().then((maplibre) => {
      if (disposed || !container.current) return;
      const start = initial.current ?? COTONOU;
      const map = new maplibre.Map({
        container: container.current,
        style: mapStyle(locale),
        center: [start.lng, start.lat],
        zoom: initial.current ? 16 : 12,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      const place = (point: Point) => {
        if (!markerRef.current) {
          markerRef.current = new maplibre.Marker({ color: "#c9471d", draggable: true }).setLngLat([point.lng, point.lat]).addTo(map);
          markerRef.current.on("dragend", () => {
            const { lng, lat } = markerRef.current!.getLngLat();
            onChangeRef.current({ lat: round(lat), lng: round(lng) });
          });
        } else {
          markerRef.current.setLngLat([point.lng, point.lat]);
        }
      };
      if (initial.current) place(initial.current);
      map.on("click", (event) => {
        const point = { lat: round(event.lngLat.lat), lng: round(event.lngLat.lng) };
        if (!insideBenin(point)) return;
        place(point);
        onChangeRef.current(point);
      });
    });
    return () => {
      disposed = true;
      markerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [available, locale]);

  // Position modifiée de l'extérieur (bouton GPS) : on déplace l'épingle et la vue.
  useEffect(() => {
    if (!value || !mapRef.current) return;
    markerRef.current?.setLngLat([value.lng, value.lat]);
  }, [value]);

  function useMyPosition() {
    if (!navigator.geolocation) return setGps("denied");
    setGps("locating");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { lat: round(coords.latitude), lng: round(coords.longitude) };
        if (!insideBenin(point)) return setGps("outside");
        setGps("idle");
        onChangeRef.current(point);
        mapRef.current?.flyTo({ center: [point.lng, point.lat], zoom: 17 });
        if (mapRef.current && !markerRef.current) {
          void loadMapLibre().then((maplibre) => {
            markerRef.current = new maplibre.Marker({ color: "#c9471d", draggable: true }).setLngLat([point.lng, point.lat]).addTo(mapRef.current!);
            markerRef.current.on("dragend", () => {
              const { lng, lat } = markerRef.current!.getLngLat();
              onChangeRef.current({ lat: round(lat), lng: round(lng) });
            });
          });
        }
      },
      () => setGps("denied"),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  return (
    <div className="location-picker">
      <div className="location-picker-head">
        <span className="field-label">{t("editor.pin")}</span>
        <button type="button" className="pill pill-outline" onClick={useMyPosition} disabled={gps === "locating"}>
          <PinIcon size={16} />
          {gps === "locating" ? t("editor.locating") : t("editor.useGps")}
        </button>
      </div>
      {gps === "denied" && <p className="field-help">{t("editor.gpsDenied")}</p>}
      {gps === "outside" && <p className="field-help">{t("editor.gpsOutside")}</p>}
      {available === false ? (
        <p className="notice notice-warning">{t("editor.mapUnavailable")}</p>
      ) : (
        <div className="location-map location-picker-map">
          <div ref={container} className="map-canvas-live" />
        </div>
      )}
      <p className="field-help">{value ? t("editor.pinPlaced") : t("editor.pinHelp")}</p>
    </div>
  );
}

function round(value: number) {
  return Math.round(value * 1e6) / 1e6;
}

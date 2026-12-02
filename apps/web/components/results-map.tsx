"use client";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { CloseIcon } from "./icons";

export interface MapItem {
  slug: string;
  title: string;
  place: string;
  price: string;
  shortPrice: string;
  unit: string;
  /** Petite variante de la photo de couverture, si l'annonce en a une. */
  photo: string | null;
  x: number;
  y: number;
}

/**
 * Carte stylisée des résultats. Les positions sont volontairement approximatives :
 * l'adresse exacte n'est partagée qu'après une visite acceptée (M5).
 */
export function ResultsMap({ items }: { items: MapItem[] }) {
  const t = useTranslations("Map");
  const [selected, setSelected] = useState<string | null>(items[0]?.slug ?? null);
  const [zoom, setZoom] = useState(1);
  const active = items.find((item) => item.slug === selected);

  return (
    <div className="map">
      <div className="map-canvas" style={{ transform: `scale(${zoom})` }}>
        <MapBackground />
        {items.map((item) => (
          <button
            key={item.slug}
            type="button"
            className={`map-pin${item.slug === selected ? " is-active" : ""}`}
            style={{ left: `${item.x}%`, top: `${item.y}%` }}
            onClick={() => setSelected(item.slug)}
            aria-pressed={item.slug === selected}
            aria-label={t("pin", { title: item.title, price: item.price })}
          >
            {item.shortPrice}
          </button>
        ))}
      </div>

      <span className="map-note">{t("approximate")}</span>

      {active && (
        <div className="map-preview" style={{ left: `clamp(16px, ${active.x}%, calc(100% - 330px))` }}>
          <button type="button" className="map-preview-close" onClick={() => setSelected(null)} aria-label={t("close")}>
            <CloseIcon size={16} />
          </button>
          <Link href={`/annonce/${active.slug}`}>
            <div className="map-preview-photo">
              {active.photo && <Image src={active.photo} alt="" fill sizes="240px" unoptimized />}
            </div>
            <div className="map-preview-body">
              <strong>
                {active.price} <small>{active.unit}</small>
              </strong>
              <span>{active.title}</span>
              <span className="muted">{active.place}</span>
            </div>
          </Link>
        </div>
      )}

      <div className="map-zoom">
        <button type="button" onClick={() => setZoom((z) => Math.min(1.6, z + 0.2))} aria-label={t("zoomIn")}>
          +
        </button>
        <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.2))} aria-label={t("zoomOut")}>
          −
        </button>
      </div>
    </div>
  );
}

function MapBackground() {
  return (
    <svg className="map-bg" viewBox="0 0 500 1180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="500" height="1180" fill="#EEE9DF" />
      <path d="M0 930 C 120 900, 260 960, 500 910 L500 1180 L0 1180 Z" fill="#C3DAD6" />
      <path d="M300 0 C 320 160, 260 300, 330 420 C 380 500, 470 520, 500 540 L500 0 Z" fill="#CFE0D9" />
      <rect x="60" y="120" width="140" height="110" rx="10" fill="#E2E3D2" />
      <rect x="80" y="560" width="160" height="120" rx="10" fill="#E2E3D2" />
      <rect x="330" y="700" width="120" height="90" rx="10" fill="#E2E3D2" />
      <path d="M0 300 L500 260" stroke="#FFFFFF" strokeWidth="14" />
      <path d="M0 640 C 160 620, 320 700, 500 660" stroke="#FFFFFF" strokeWidth="18" fill="none" />
      <path d="M140 0 L 220 1180" stroke="#FFFFFF" strokeWidth="12" />
      <path d="M380 560 L 300 1180" stroke="#FFFFFF" strokeWidth="10" />
      <path d="M0 820 L 500 780" stroke="#FFFFFF" strokeWidth="8" />
      <path d="M0 460 L 500 470" stroke="#F8F4EC" strokeWidth="6" />
      <path d="M60 0 L 40 1180" stroke="#F8F4EC" strokeWidth="5" />
    </svg>
  );
}

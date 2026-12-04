"use client";

import { MODERATION_STATS_PERIODS, type ModerationStats } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { moderationStatsApi } from "@/lib/moderation-api";
import { BarChartIcon, ChevronDownIcon, TableIcon } from "../icons";

/** Séries empilées de bas en haut ; couleurs validées (contraste et daltonisme) sur fond blanc. */
const SERIES = [
  { key: "approved", color: "var(--series-approved)" },
  { key: "refused", color: "var(--series-refused)" },
  { key: "removed", color: "var(--series-removed)" },
] as const;
type SeriesKey = (typeof SERIES)[number]["key"];

const HEIGHT = 240;
const MARGIN = { top: 12, right: 8, bottom: 28, left: 36 };
const BAR_MAX = 24;
const GAP = 2;
const RADIUS = 4;
const TOOLTIP_WIDTH = 190;

/** Graduations « rondes » (1, 2, 5 × 10ⁿ), cinq au plus. */
function ticksFor(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= raw) ?? power * 10;
  const ticks: number[] = [];
  for (let value = 0; value <= max + step * 0.001; value += step) ticks.push(value);
  if (ticks.at(-1)! < max) ticks.push(ticks.at(-1)! + step);
  return ticks.map((value) => Math.round(value));
}

/** Rectangle aux coins supérieurs arrondis (bout de donnée), carré sur la ligne de base. */
function topRoundedRect(x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.max(0, Math.min(radius, height, width / 2));
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

/** Tableau de bord : décisions de modération par jour, en barres empilées. */
export function DecisionsChart() {
  const t = useTranslations("Admin");
  const locale = useLocale();
  const [days, setDays] = useState<number>(14);
  const [view, setView] = useState<"chart" | "table">("chart");
  const [loaded, setLoaded] = useState<{ days: number; data: ModerationStats | null } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(640);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void moderationStatsApi.stats(days).then((result) => active && setLoaded({ days, data: result.ok ? result.data : null }));
    return () => {
      active = false;
    };
  }, [days]);

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => entry && setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const stats = loaded?.days === days ? loaded.data : null;
  const dateFormat = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
  const longDate = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const label = (iso: string, long = false) => (long ? longDate : dateFormat).format(new Date(`${iso}T00:00:00Z`));
  const number = (value: number) => value.toLocaleString(locale === "en" ? "en-US" : "fr-FR");

  const rows = stats?.days ?? [];
  const totalOf = (row: Record<SeriesKey, number>) => row.approved + row.refused + row.removed;
  const max = Math.max(0, ...rows.map(totalOf));
  const ticks = ticksFor(max);
  const top = ticks.at(-1)!;
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const band = rows.length ? plotWidth / rows.length : plotWidth;
  const barWidth = Math.min(BAR_MAX, band * 0.62);
  const y = (value: number) => MARGIN.top + plotHeight - (value / top) * plotHeight;
  // Une étiquette de date sur n, pour qu'elles ne se chevauchent pas.
  const labelEvery = Math.max(1, Math.ceil(56 / band));
  const empty = stats !== null && max === 0;
  const hovered = hover !== null ? rows[hover] : undefined;

  return (
    <section className="admin-panel viz-root">
      <header className="admin-panel-head chart-head">
        <div>
          <h2>{t("chart.title")}</h2>
          <p>{t("chart.subtitle")}</p>
        </div>
        <div className="chart-filters">
          <label className="chart-period">
            <span className="visually-hidden">{t("chart.period")}</span>
            <span className="pager-select">
              <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
                {MODERATION_STATS_PERIODS.map((period) => (
                  <option key={period} value={period}>
                    {t("chart.days", { count: period })}
                  </option>
                ))}
              </select>
              <ChevronDownIcon size={14} />
            </span>
          </label>
          <div className="view-toggle" role="group" aria-label={t("chart.view")}>
            <button type="button" aria-pressed={view === "chart"} onClick={() => setView("chart")}>
              <BarChartIcon size={16} />
              {t("chart.viewChart")}
            </button>
            <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>
              <TableIcon size={16} />
              {t("chart.viewTable")}
            </button>
          </div>
        </div>
      </header>

      <ul className="chart-legend">
        {SERIES.map((series) => (
          <li key={series.key}>
            <span className="chart-swatch" style={{ background: series.color }} aria-hidden="true" />
            <span>
              {t(`chart.series.${series.key}`)}
              {series.key === "removed" && <span className="chart-legend-hint"> ({t("chart.seriesHint.removed")})</span>}
            </span>
            <strong>{stats ? number(stats.totals[series.key]) : "—"}</strong>
          </li>
        ))}
      </ul>

      <div ref={box} className="chart-box">
        {stats === null ? (
          <div className="chart-placeholder" style={{ height: HEIGHT }} />
        ) : view === "table" ? (
          <div className="chart-table-wrap">
            <table className="chart-table">
              <thead>
                <tr>
                  <th scope="col">{t("chart.date")}</th>
                  {SERIES.map((series) => (
                    <th key={series.key} scope="col">
                      {t(`chart.series.${series.key}`)}
                    </th>
                  ))}
                  <th scope="col">{t("chart.total")}</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((row) => (
                  <tr key={row.date}>
                    <th scope="row">{label(row.date, true)}</th>
                    {SERIES.map((series) => (
                      <td key={series.key}>{number(row[series.key])}</td>
                    ))}
                    <td>
                      <strong>{number(totalOf(row))}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="chart-plot" onMouseLeave={() => setHover(null)}>
            <svg
              width={width}
              height={HEIGHT}
              role="img"
              aria-label={t("chart.chartLabel", { approved: stats.totals.approved, refused: stats.totals.refused, removed: stats.totals.removed })}
            >
              {ticks.map((tick) => (
                <g key={tick}>
                  <line className="chart-grid" x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} />
                  <text className="chart-axis" x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                    {number(tick)}
                  </text>
                </g>
              ))}
              {rows.map((row, index) => {
                const x = MARGIN.left + index * band + (band - barWidth) / 2;
                const parts = SERIES.map((series) => ({ ...series, value: row[series.key] })).filter((part) => part.value > 0);
                let base = 0;
                return (
                  <g key={row.date} className={hover !== null && hover !== index ? "is-dimmed" : undefined}>
                    {parts.map((part, partIndex) => {
                      const y0 = y(base);
                      base += part.value;
                      const y1 = y(base);
                      const isTop = partIndex === parts.length - 1;
                      // Écart de 2 px couleur fond entre deux segments empilés.
                      const height = Math.max(1, y0 - y1 - (isTop ? 0 : GAP));
                      const yTop = isTop ? y1 : y1 + GAP;
                      return isTop ? (
                        <path key={part.key} d={topRoundedRect(x, yTop, barWidth, height, RADIUS)} fill={part.color} />
                      ) : (
                        <rect key={part.key} x={x} y={yTop} width={barWidth} height={height} fill={part.color} />
                      );
                    })}
                    {index % labelEvery === (rows.length - 1) % labelEvery && (
                      <text className="chart-axis" x={x + barWidth / 2} y={HEIGHT - 8} textAnchor="middle">
                        {label(row.date)}
                      </text>
                    )}
                    {/* Zone de survol : toute la hauteur de la colonne, plus large que la barre. */}
                    <rect
                      className="chart-hit"
                      x={MARGIN.left + index * band}
                      y={MARGIN.top}
                      width={band}
                      height={plotHeight}
                      onMouseEnter={() => setHover(index)}
                    />
                  </g>
                );
              })}
              <line className="chart-baseline" x1={MARGIN.left} x2={width - MARGIN.right} y1={y(0)} y2={y(0)} />
            </svg>
            {empty && <p className="chart-empty">{t("chart.empty")}</p>}
            {hovered && hover !== null && (
              <div
                className="chart-tooltip"
                role="status"
                // En haut du graphique, à côté de la colonne (à droite, ou à gauche près du bord) : jamais dessus.
                style={
                  MARGIN.left + (hover + 1) * band + TOOLTIP_WIDTH + 8 <= width
                    ? { left: MARGIN.left + (hover + 1) * band + 8, top: MARGIN.top }
                    : { left: Math.max(0, MARGIN.left + hover * band - TOOLTIP_WIDTH - 8), top: MARGIN.top }
                }
              >
                <strong>{label(hovered.date, true)}</strong>
                <ul>
                  {[...SERIES].reverse().map((series) => (
                    <li key={series.key}>
                      <span className="chart-swatch" style={{ background: series.color }} aria-hidden="true" />
                      {t(`chart.series.${series.key}`)}
                      <b>{number(hovered[series.key])}</b>
                    </li>
                  ))}
                </ul>
                <span className="chart-tooltip-total">
                  {t("chart.total")} <b>{number(totalOf(hovered))}</b>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

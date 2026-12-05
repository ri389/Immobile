"use client";

import { DISPLAY_TIME_ZONE, VISIT_MAX_SLOTS, VISIT_MIN_HOURS_AHEAD } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { CheckIcon, CloseIcon } from "../icons";

/** Heures proposées (heure du Bénin) : de quoi couvrir la journée sans liste interminable. */
const TIMES = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00", "18:30"];
const DAYS_SHOWN = 14;
const noop = () => () => {};
const nowMinute = () => Math.floor(Date.now() / 60_000);

/** Créneau ISO à l'heure du Bénin (UTC+1, sans changement saisonnier). */
export function beninIso(day: string, time: string) {
  return `${day}T${time}:00+01:00`;
}

/** Jour au format AAAA-MM-JJ à l'heure du Bénin, `offset` jours après aujourd'hui. */
function beninDay(nowMs: number, offset: number) {
  return new Date(nowMs + 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Choix de créneaux en deux touchers : un jour (pastilles), puis une heure. Les créneaux trop proches
 * (moins de 24 h) sont grisés. Sert au visiteur comme au vendeur qui propose d'autres dates.
 */
export function SlotPicker({ value, onChange, max = VISIT_MAX_SLOTS }: { value: string[]; onChange: (slots: string[]) => void; max?: number }) {
  const t = useTranslations("Visits.picker");
  const locale = useLocale();
  // Minute courante côté navigateur ; null au rendu serveur (pas de dates figées au build).
  const minute = useSyncExternalStore(noop, nowMinute, () => null);
  const [day, setDay] = useState<string | null>(null);
  if (minute === null) return <div className="slot-picker is-loading" />;

  const now = minute * 60_000;
  const lang = locale === "en" ? "en-GB" : "fr-FR";
  const dayLabel = (iso: string, part: "weekday" | "day") =>
    new Intl.DateTimeFormat(lang, part === "weekday" ? { weekday: "short", timeZone: DISPLAY_TIME_ZONE } : { day: "numeric", month: "short", timeZone: DISPLAY_TIME_ZONE }).format(
      new Date(beninIso(iso, "12:00")),
    );
  const slotLabel = (iso: string) => {
    const date = new Date(iso);
    return t("slot", {
      date: new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", timeZone: DISPLAY_TIME_ZONE }).format(date),
      time: new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit", timeZone: DISPLAY_TIME_ZONE }).format(date),
    });
  };
  const tooSoon = (iso: string) => new Date(iso).getTime() - now < VISIT_MIN_HOURS_AHEAD * 3_600_000;
  const days = Array.from({ length: DAYS_SHOWN }, (_, index) => beninDay(now, index + 1)).filter((candidate) =>
    TIMES.some((time) => !tooSoon(beninIso(candidate, time))),
  );
  const full = value.length >= max;

  function toggle(iso: string) {
    if (value.includes(iso)) onChange(value.filter((slot) => slot !== iso));
    else if (!full) onChange([...value, iso].sort());
  }

  return (
    <div className="slot-picker">
      <p className="field-help">{t("hint", { max })}</p>
      <div className="slot-days" role="group" aria-label={t("days")}>
        {days.map((candidate) => {
          const picked = value.filter((slot) => slot.startsWith(candidate)).length;
          return (
            <button key={candidate} type="button" className="slot-day" aria-pressed={day === candidate} onClick={() => setDay(candidate)}>
              <span>{dayLabel(candidate, "weekday")}</span>
              <strong>{dayLabel(candidate, "day")}</strong>
              {picked > 0 && <i className="slot-day-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {day && (
        <div className="slot-times" role="group" aria-label={t("times")}>
          {TIMES.map((time) => {
            const iso = beninIso(day, time);
            const selected = value.includes(iso);
            const disabled = tooSoon(iso) || (full && !selected);
            return (
              <button key={time} type="button" className="slot-time" aria-pressed={selected} disabled={disabled} title={tooSoon(iso) ? t("tooSoon") : undefined} onClick={() => toggle(iso)}>
                {selected && <CheckIcon size={13} />}
                {time}
              </button>
            );
          })}
        </div>
      )}
      {value.length > 0 && (
        <div className="slot-chosen">
          <span className="field-label">{t("chosen", { count: value.length, max })}</span>
          <ul>
            {value.map((slot) => (
              <li key={slot}>
                {slotLabel(slot)}
                <button type="button" onClick={() => toggle(slot)} aria-label={t("remove")}>
                  <CloseIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

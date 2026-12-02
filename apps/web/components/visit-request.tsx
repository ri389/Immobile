"use client";

import { DISPLAY_TIME_ZONE } from "@immobile/shared";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { CalendarIcon, CheckIcon } from "./icons";

/** Créneaux proposés à partir de demain (heure du Bénin, RG-GEN-06). */
const SLOT_TEMPLATES = [
  { inDays: 1, hour: 10, minute: 0 },
  { inDays: 3, hour: 9, minute: 30 },
  { inDays: 5, hour: 16, minute: 0 },
];

const noop = () => () => {};
/** Jour courant côté navigateur ; null pendant le rendu serveur (pas de dates figées au build). */
const todayKey = () => new Date().toISOString().slice(0, 10);
const serverToday = () => null;

export function VisitRequest({ sellerName }: { sellerName: string }) {
  const t = useTranslations("Visit");
  const format = useFormatter();
  const today = useSyncExternalStore(noop, todayKey, serverToday);
  const [picked, setPicked] = useState(0);
  const [sent, setSent] = useState(false);

  const slots = today
    ? SLOT_TEMPLATES.map(({ inDays, hour, minute }) => {
        const date = new Date(`${today}T00:00:00+01:00`);
        date.setUTCDate(date.getUTCDate() + inDays);
        date.setUTCHours(hour - 1, minute);
        return {
          day: format.dateTime(date, { weekday: "short", day: "numeric", month: "short", timeZone: DISPLAY_TIME_ZONE }),
          time: format.dateTime(date, { hour: "2-digit", minute: "2-digit", timeZone: DISPLAY_TIME_ZONE }),
        };
      })
    : [];
  const chosen = slots[picked];

  if (sent && chosen) {
    return (
      <div className="visit-sent" role="status">
        <strong>{t("sent", { slot: t("slot", { date: chosen.day, time: chosen.time }) })}</strong>
        <ol>
          <li className="done">
            <span className="visit-step-dot">
              <CheckIcon size={12} />
            </span>
            {t("step1", { name: sellerName })}
          </li>
          <li className="current">
            <span className="visit-step-dot" />
            {t("step2")}
          </li>
          <li>
            <span className="visit-step-dot" />
            {t("step3")}
          </li>
        </ol>
        <button type="button" className="link-button" onClick={() => setSent(false)}>
          {t("change")}
        </button>
        <small>{t("demo")}</small>
      </div>
    );
  }

  return (
    <div className="visit-form">
      <span className="visit-label" id="visit-slots">
        {t("chooseSlot")}
      </span>
      <div className="visit-slots" role="group" aria-labelledby="visit-slots">
        {slots.length === 0 && <span className="visit-loading">{t("loading")}</span>}
        {slots.map((slot, index) => (
          <button
            key={slot.day}
            type="button"
            className="visit-slot"
            aria-pressed={index === picked}
            onClick={() => setPicked(index)}
          >
            <span>{slot.day}</span>
            <strong>{slot.time}</strong>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-primary btn-lg" disabled={!chosen} onClick={() => setSent(true)}>
        <CalendarIcon />
        {t("request")}
      </button>
    </div>
  );
}

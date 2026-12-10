"use client";

import { VISIT_CANCEL_REASON_LABELS, VISIT_CANCEL_REASONS, type Locale, type VisitCancelReason } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";

/**
 * Annulation d'une visite : motif choisi dans une liste (selon qu'on est client ou vendeur),
 * précision libre, obligatoire pour « Autre motif ». Le motif est transmis à l'autre partie.
 */
export function CancelVisitForm({
  role,
  counterpart,
  busy,
  onConfirm,
  onBack,
}: {
  role: "client" | "seller";
  counterpart: string;
  busy: boolean;
  onConfirm: (reason: VisitCancelReason, note: string | undefined) => void;
  onBack: () => void;
}) {
  const t = useTranslations("Visits.cancelForm");
  const locale = useLocale() as Locale;
  const name = useId();
  const [reason, setReason] = useState<VisitCancelReason | null>(null);
  const [note, setNote] = useState("");
  const noteRequired = reason === "other";
  const ready = reason !== null && (!noteRequired || note.trim().length >= 5);

  return (
    <form
      className="cancel-visit"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onConfirm(reason, note.trim() || undefined);
      }}
    >
      <fieldset className="cancel-reasons">
        <legend className="field-label">{t("title")}</legend>
        {VISIT_CANCEL_REASONS[role].map((code) => (
          <label key={code} className={`cancel-reason${reason === code ? " is-selected" : ""}`}>
            <input type="radio" name={name} value={code} checked={reason === code} onChange={() => setReason(code)} />
            <span>{VISIT_CANCEL_REASON_LABELS[code][locale]}</span>
          </label>
        ))}
      </fieldset>
      {reason && (
        <label className="field">
          <span className="field-label">{noteRequired ? t("noteRequired") : t("note")}</span>
          <textarea
            className="textarea"
            rows={2}
            maxLength={500}
            value={note}
            required={noteRequired}
            placeholder={t("notePlaceholder")}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
      )}
      <p className="cancel-visit-hint">{t("hint", { name: counterpart })}</p>
      <div className="visit-card-actions">
        <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
          {t("back")}
        </button>
        <button type="submit" className="btn btn-danger btn-sm" disabled={!ready || busy}>
          {t("confirm")}
        </button>
      </div>
    </form>
  );
}

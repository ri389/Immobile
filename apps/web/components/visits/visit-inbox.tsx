"use client";

import { DISPLAY_TIME_ZONE, type Locale, type VisitRequestDto } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { visitsApi } from "@/lib/visits-api";
import { CalendarIcon, CheckIcon, PhoneIcon } from "../icons";
import { ListingImage } from "../listing-image";
import { CancelVisitForm } from "./cancel-visit-form";
import { SlotPicker } from "./slot-picker";

type Mode = { id: string; kind: "propose" | "refuse" | "cancel" } | { id: string; kind: "conflict"; slotId: string } | null;

export function useVisitFormat() {
  const locale = useLocale() as Locale;
  const t = useTranslations("Visits.inbox");
  const lang = locale === "en" ? "en-GB" : "fr-FR";
  return {
    slot: (iso: string) => {
      const date = new Date(iso);
      return t("at", {
        date: new Intl.DateTimeFormat(lang, {
          weekday: "short",
          day: "numeric",
          month: "short",
          timeZone: DISPLAY_TIME_ZONE,
        }).format(date),
        time: new Intl.DateTimeFormat(lang, {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: DISPLAY_TIME_ZONE,
        }).format(date),
      });
    },
    date: (iso: string) =>
      new Intl.DateTimeFormat(lang, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: DISPLAY_TIME_ZONE,
      }).format(new Date(iso)),
    relative: (iso: string) => {
      const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
      const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
      if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
      if (Math.abs(minutes) < 60 * 24) return rtf.format(Math.round(minutes / 60), "hour");
      return rtf.format(Math.round(minutes / 1440), "day");
    },
  };
}

/**
 * Demandes de visite reçues, en tête de l'espace vendeur : un toucher sur un créneau suffit à accepter.
 * Proposer d'autres dates ou refuser se fait en deux gestes, sur la même carte.
 */
export function VisitInbox() {
  const t = useTranslations("Visits.inbox");
  const tStatus = useTranslations("Visits.status");
  const format = useVisitFormat();
  const highlight = useSearchParams().get("visite");
  const [visits, setVisits] = useState<VisitRequestDto[] | null>(null);
  // Heure de référence (créneaux passés, visites à venir) : figée au chargement des demandes.
  const [now, setNow] = useState(0);
  const [mode, setMode] = useState<Mode>(null);
  const [slots, setSlots] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    id: string;
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    void visitsApi.received().then((result) => {
      if (!active) return;
      setNow(Date.now());
      setVisits(result.ok ? result.data : []);
    });
    return () => {
      active = false;
    };
  }, []);

  // Lien de l'e-mail (?visite=…) : on amène la demande à l'écran.
  useEffect(() => {
    if (!highlight || !visits) return;
    document.getElementById(`visite-${highlight}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight, visits]);

  if (visits === null) return null;

  const acceptedSlot = (visit: VisitRequestDto) => visit.slots.find((slot) => slot.id === visit.acceptedSlotId);
  const toAnswer = visits.filter((visit) => visit.status === "requested");
  const upcoming = visits
    .filter((visit) => visit.status === "accepted" && new Date(acceptedSlot(visit)?.startsAt ?? 0).getTime() > now)
    .sort((a, b) => acceptedSlot(a)!.startsAt.localeCompare(acceptedSlot(b)!.startsAt));
  const waiting = visits.filter((visit) => visit.status === "reschedule_proposed");

  function replace(updated: VisitRequestDto) {
    setVisits((current) => current?.map((visit) => (visit.id === updated.id ? updated : visit)) ?? null);
  }

  function open(next: Mode) {
    setMode(next);
    setSlots([]);
    setText("");
    setNotice(null);
  }

  async function run(id: string, action: () => ReturnType<typeof visitsApi.accept>, done: "accepted" | "proposed" | "refused" | "cancelled", slotId?: string) {
    setBusy(id);
    setNotice(null);
    const result = await action();
    setBusy(null);
    if (result.ok) {
      replace(result.data);
      setMode(null);
      setNotice({ id, kind: "ok", text: t(`done.${done}`) });
    } else if (result.code === "slot_conflict" && slotId) {
      setMode({ id, kind: "conflict", slotId });
    } else {
      setNotice({ id, kind: "error", text: t("error") });
    }
  }

  return (
    <section ref={section} className="visit-inbox" id="visites" aria-labelledby="visit-inbox-title">
      <header className="visit-inbox-head">
        <h2 id="visit-inbox-title" className="serif">
          {t("title")}
        </h2>
        {toAnswer.length > 0 && <span className="visit-count">{toAnswer.length}</span>}
      </header>

      {toAnswer.length === 0 && upcoming.length === 0 && waiting.length === 0 && <p className="visit-empty">{t("empty")}</p>}

      {toAnswer.length > 0 && (
        <ul className="visit-cards">
          {toAnswer.map((visit) => (
            <li key={visit.id} id={`visite-${visit.id}`} className={`visit-card${highlight === visit.id ? " is-highlighted" : ""}`}>
              <div className="visit-card-top">
                <span className="visit-card-photo">
                  <ListingImage media={visit.listing.cover} alt="" sizes="96px" />
                </span>
                <div className="visit-card-who">
                  <strong>{visit.counterpart.displayName}</strong>
                  <span className="visit-card-listing">{visit.listing.title}</span>
                  <span className="visit-card-meta">
                    {t("received", { when: format.relative(visit.createdAt) })} · <b>{t("deadline", { date: format.date(visit.expiresAt) })}</b>
                  </span>
                </div>
              </div>
              {visit.message && <p className="visit-card-message">{t("message", { message: visit.message })}</p>}
              <p className="visit-card-phone">
                <PhoneIcon size={15} />
                {visit.counterpart.phone ? t("phone", { phone: visit.counterpart.phone }) : t("noPhone")}
              </p>

              {notice?.id === visit.id && (
                <p className={`form-status${notice.kind === "error" ? " form-status-error" : ""}`} role={notice.kind === "error" ? "alert" : "status"}>
                  {notice.text}
                </p>
              )}

              {mode?.id === visit.id && mode.kind === "conflict" ? (
                <div className="visit-card-panel">
                  <p className="notice notice-warning">{t("conflict")}</p>
                  <div className="visit-card-actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setMode(null)}>
                      {t("back")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy === visit.id}
                      onClick={() => run(visit.id, () => visitsApi.accept(visit.id, mode.slotId, true), "accepted")}
                    >
                      {t("confirmAnyway")}
                    </button>
                  </div>
                </div>
              ) : mode?.id === visit.id && mode.kind === "propose" ? (
                <div className="visit-card-panel">
                  <SlotPicker value={slots} onChange={setSlots} />
                  <label className="field">
                    <span className="field-label">{t("proposalMessage")}</span>
                    <textarea className="textarea" rows={2} maxLength={500} value={text} onChange={(event) => setText(event.target.value)} />
                  </label>
                  <div className="visit-card-actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setMode(null)}>
                      {t("back")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={slots.length === 0 || busy === visit.id}
                      onClick={() => run(visit.id, () => visitsApi.propose(visit.id, slots, text.trim() || undefined), "proposed")}
                    >
                      {t("sendProposal")}
                    </button>
                  </div>
                </div>
              ) : mode?.id === visit.id && mode.kind === "refuse" ? (
                <div className="visit-card-panel">
                  <label className="field">
                    <span className="field-label">{t("refuseReason")}</span>
                    <textarea className="textarea" rows={2} maxLength={500} value={text} onChange={(event) => setText(event.target.value)} />
                  </label>
                  <div className="type-pills">
                    {(t.raw("refusePresets") as string[]).map((preset) => (
                      <button key={preset} type="button" className="type-pill review-preset" aria-pressed={text === preset} onClick={() => setText(preset)}>
                        {preset}
                      </button>
                    ))}
                  </div>
                  <div className="visit-card-actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setMode(null)}>
                      {t("back")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={text.trim().length < 5 || busy === visit.id}
                      onClick={() => run(visit.id, () => visitsApi.refuse(visit.id, text.trim()), "refused")}
                    >
                      {t("confirmRefuse")}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <span className="visit-card-hint">{t("acceptHint")}</span>
                  <div className="visit-accept-slots">
                    {visit.slots
                      .filter((slot) => slot.proposedBy === "client")
                      .map((slot) => (
                        <button
                          key={slot.id}
                          type="button"
                          className="visit-accept"
                          disabled={busy === visit.id || new Date(slot.startsAt).getTime() <= now}
                          onClick={() => run(visit.id, () => visitsApi.accept(visit.id, slot.id), "accepted", slot.id)}
                        >
                          <CheckIcon size={16} />
                          <span>{format.slot(slot.startsAt)}</span>
                          <b>{t("accept")}</b>
                        </button>
                      ))}
                  </div>
                  <div className="visit-card-secondary">
                    <button type="button" className="link-button" onClick={() => open({ id: visit.id, kind: "propose" })}>
                      <CalendarIcon size={15} />
                      {t("propose")}
                    </button>
                    <button type="button" className="link-button visit-refuse" onClick={() => open({ id: visit.id, kind: "refuse" })}>
                      {t("refuse")}
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {(upcoming.length > 0 || waiting.length > 0) && (
        <div className="visit-upcoming">
          <h3>{t("upcoming")}</h3>
          <ul>
            {[...upcoming, ...waiting].map((visit) => {
              const slot = acceptedSlot(visit);
              return (
                <li key={visit.id} id={`visite-${visit.id}`} className={highlight === visit.id ? "is-highlighted" : undefined}>
                  <span className={`visit-status status-${visit.status}`}>{tStatus(visit.status)}</span>
                  <span className="visit-upcoming-text">
                    <strong>{slot ? format.slot(slot.startsAt) : t("waitingClient")}</strong>
                    <span>
                      {visit.counterpart.displayName} · {visit.listing.title}
                      {visit.counterpart.phone ? ` · ${visit.counterpart.phone}` : ""}
                    </span>
                  </span>
                  {notice?.id === visit.id ? (
                    <span className="visit-upcoming-note">{notice.text}</span>
                  ) : mode?.id === visit.id && mode.kind === "cancel" ? null : (
                    <button type="button" className="link-button visit-refuse" onClick={() => open({ id: visit.id, kind: "cancel" })}>
                      {t("cancel")}
                    </button>
                  )}
                  {mode?.id === visit.id && mode.kind === "cancel" && (
                    <CancelVisitForm
                      role="seller"
                      counterpart={visit.counterpart.displayName}
                      busy={busy === visit.id}
                      onBack={() => setMode(null)}
                      onConfirm={(reason, note) => run(visit.id, () => visitsApi.cancel(visit.id, reason, note), "cancelled")}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <p className="visit-safety">{t("safety")}</p>
        </div>
      )}
    </section>
  );
}

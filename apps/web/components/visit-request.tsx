"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/session";
import { visitsApi } from "@/lib/visits-api";
import { CalendarIcon, CheckIcon } from "./icons";
import { SlotPicker } from "./visits/slot-picker";

const KNOWN_ERRORS = ["visit_already_active", "visit_daily_limit", "own_listing", "listing_not_available", "invalid_slot"];

/** Demande de visite depuis la fiche annonce (M10) : créneaux, message, partage facultatif du numéro. */
export function VisitRequest({ listingId, sellerName }: { listingId: string; sellerName: string }) {
  const t = useTranslations("Visits.request");
  const session = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [sharePhone, setSharePhone] = useState(false);
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" } | { kind: "error"; code: string }>({ kind: "idle" });

  if (session.status !== "authenticated") {
    return (
      <div className="visit-form">
        <Link className="btn btn-primary btn-lg" href={{ pathname: "/connexion", query: { next: pathname } }}>
          <CalendarIcon />
          {t("login")}
        </Link>
        <small className="visit-hint">{t("loginHint")}</small>
      </div>
    );
  }

  if (state.kind === "sent") {
    return (
      <div className="visit-sent" role="status">
        <span className="visit-sent-icon">
          <CheckIcon size={18} />
        </span>
        <strong>{t("sentTitle", { name: sellerName })}</strong>
        <p>{t("sentText")}</p>
        <Link className="btn btn-outline btn-block" href="/mes-visites">
          {t("follow")}
        </Link>
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-primary btn-lg" onClick={() => setOpen(true)}>
        <CalendarIcon />
        {t("title")}
      </button>
    );
  }

  async function send() {
    setState({ kind: "sending" });
    const result = await visitsApi.create(listingId, { slots, message: message.trim() || undefined, sharePhone });
    if (result.ok) setState({ kind: "sent" });
    else setState({ kind: "error", code: KNOWN_ERRORS.includes(result.code ?? "") ? result.code! : "generic" });
  }

  return (
    <div className="visit-form">
      <strong className="visit-title">{t("title")}</strong>
      <p className="visit-hint">{t("intro", { name: sellerName })}</p>
      <SlotPicker value={slots} onChange={setSlots} />
      <label className="field">
        <span className="field-label">{t("message")}</span>
        <textarea className="textarea" rows={2} maxLength={1000} value={message} placeholder={t("messagePlaceholder")} onChange={(event) => setMessage(event.target.value)} />
      </label>
      <label className="checkbox checkbox-small">
        <input type="checkbox" checked={sharePhone} onChange={(event) => setSharePhone(event.target.checked)} />
        <span>{t("sharePhone")}</span>
      </label>
      {state.kind === "error" && (
        <p className="form-status form-status-error" role="alert">
          {t(`errors.${state.code}` as "errors.generic")}
          {state.code === "visit_already_active" && (
            <>
              {" "}
              <Link href="/mes-visites" className="inline-link">
                {t("follow")}
              </Link>
            </>
          )}
        </p>
      )}
      <button type="button" className="btn btn-primary btn-lg" disabled={slots.length === 0 || state.kind === "sending"} onClick={send}>
        <CalendarIcon />
        {state.kind === "sending" ? t("sending") : t("submit")}
      </button>
    </div>
  );
}

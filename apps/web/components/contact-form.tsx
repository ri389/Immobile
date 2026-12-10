"use client";

import { CONTACT_TOPIC_LABELS, CONTACT_TOPICS, type ContactTopic, type Locale } from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiPost } from "@/lib/api";
import { useSession } from "@/lib/session";
import { CheckIcon, MailIcon, UserIcon } from "./icons";

type State = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; name: string; email: string } | { kind: "error"; text: string };

/** Formulaire de contact : nom, e-mail (prérempli si connecté), sujet en liste, message. */
export function ContactForm() {
  const t = useTranslations("Contact");
  const locale = useLocale() as Locale;
  const session = useSession();
  const requested = useSearchParams().get("sujet");
  // null : champ pas encore touché, on montre ce que le compte connecté fournit.
  const [typedName, setName] = useState<string | null>(null);
  const [typedEmail, setEmail] = useState<string | null>(null);
  const [topic, setTopic] = useState<ContactTopic | null>(
    requested && (CONTACT_TOPICS as readonly string[]).includes(requested) ? (requested as ContactTopic) : null,
  );
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  const user = session.status === "authenticated" ? session.user : null;
  const name = typedName ?? user?.displayName ?? "";
  const email = typedEmail ?? user?.email ?? "";

  const ready = name.trim().length >= 2 && /\S+@\S+\.\S+/.test(email) && topic !== null && message.trim().length >= 20;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!ready || !topic) return;
    setState({ kind: "sending" });
    const result = await apiPost<{ received: true }>("/contact", { name, email, topic, message, locale, website: website || undefined });
    if (result.ok) {
      setState({ kind: "sent", name: name.trim(), email: email.trim() });
      setMessage("");
      setTopic(null);
    } else {
      const text = result.status === 429 ? t("errors.tooMany") : result.status === 400 ? t("errors.invalid") : t("errors.generic");
      setState({ kind: "error", text });
    }
  }

  if (state.kind === "sent") {
    return (
      <div className="contact-sent" role="status">
        <span className="contact-sent-icon">
          <CheckIcon size={22} />
        </span>
        <h2 className="serif">{t("sentTitle", { name: state.name })}</h2>
        <p>{t.rich("sentText", { email: state.email, b: (chunks) => <strong className="nowrap">{chunks}</strong> })}</p>
        <button type="button" className="btn btn-outline" onClick={() => setState({ kind: "idle" })}>
          {t("sendAnother")}
        </button>
      </div>
    );
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit} noValidate>
      <div className="contact-row">
        <label className="field">
          <span className="field-label">{t("name")}</span>
          <span className="field-input">
            <UserIcon />
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("namePlaceholder")} autoComplete="name" maxLength={80} required />
          </span>
        </label>
        <label className="field">
          <span className="field-label">{t("email")}</span>
          <span className="field-input">
            <MailIcon />
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="vous@exemple.com" autoComplete="email" maxLength={254} required />
          </span>
          <span className="field-help">{t("emailHelp")}</span>
        </label>
      </div>

      <fieldset className="contact-topics">
        <legend className="field-label">{t("topic")}</legend>
        <div className="type-pills">
          {CONTACT_TOPICS.map((code) => (
            <button key={code} type="button" className="type-pill" aria-pressed={topic === code} onClick={() => setTopic(code)}>
              {CONTACT_TOPIC_LABELS[code][locale]}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="field">
        <span className="field-label">
          {t("message")}
          <small className="contact-count">{t("messageCount", { count: message.length })}</small>
        </span>
        <textarea
          className="textarea"
          rows={7}
          maxLength={2000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={t("messagePlaceholder")}
          required
        />
      </label>

      {/* Champ piège pour les robots : invisible et ignoré des lecteurs d'écran. */}
      <input className="contact-trap" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(event) => setWebsite(event.target.value)} />

      {state.kind === "error" && (
        <p className="form-status form-status-error" role="alert">
          {state.text}
        </p>
      )}
      <button type="submit" className="btn btn-primary contact-submit" disabled={!ready || state.kind === "sending"}>
        {state.kind === "sending" ? t("sending") : t("submit")}
      </button>
    </form>
  );
}

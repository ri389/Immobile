import type { Locale } from "@immobile/shared";
import { renderLayout, renderText, type LayoutContent } from "./layout";

export interface AccountLockedData {
  locale: Locale;
  displayName: string;
  /** Lien vers « Mot de passe oublié ». */
  link: string;
  lockedMinutes: number;
  failedAttempts: number;
}

function duration(minutes: number, locale: Locale): string {
  if (minutes < 60) return locale === "fr" ? `${minutes} minutes` : `${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  if (locale === "fr") return hours > 1 ? `${hours} heures` : "1 heure";
  return hours > 1 ? `${hours} hours` : "1 hour";
}

const COPY: Record<Locale, (data: AccountLockedData) => Omit<LayoutContent, "locale"> & { subject: string }> = {
  fr: ({ displayName, link, lockedMinutes, failedAttempts }) => ({
    subject: "Alerte de sécurité : connexion bloquée",
    preheader: `${failedAttempts} tentatives de connexion ont échoué sur votre compte.`,
    heading: "Connexion temporairement bloquée",
    paragraphs: [
      `Bonjour ${displayName},`,
      `${failedAttempts} tentatives de connexion à votre compte Immobile ont échoué de suite. Par sécurité, la connexion est bloquée pendant ${duration(lockedMinutes, "fr")}.`,
      "Si c'était vous, patientez puis réessayez. Sinon, quelqu'un essaie peut-être de deviner votre mot de passe : changez-le dès maintenant.",
    ],
    button: { label: "Changer mon mot de passe", url: link },
    notes: ["Immobile ne vous demandera jamais votre mot de passe par téléphone, SMS ou WhatsApp."],
    linkHint: "Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :",
  }),
  en: ({ displayName, link, lockedMinutes, failedAttempts }) => ({
    subject: "Security alert: sign-in blocked",
    preheader: `${failedAttempts} sign-in attempts failed on your account.`,
    heading: "Sign-in temporarily blocked",
    paragraphs: [
      `Hello ${displayName},`,
      `${failedAttempts} sign-in attempts to your Immobile account failed in a row. For your security, sign-in is blocked for ${duration(lockedMinutes, "en")}.`,
      "If this was you, wait and try again. If not, someone may be trying to guess your password: change it now.",
    ],
    button: { label: "Change my password", url: link },
    notes: ["Immobile will never ask for your password by phone, SMS or WhatsApp."],
    linkHint: "If the button doesn't work, paste this link into your browser:",
  }),
};

export function accountLockedTemplate(data: AccountLockedData) {
  const { subject, ...rest } = COPY[data.locale](data);
  const content: LayoutContent = { locale: data.locale, ...rest };
  return { subject, html: renderLayout(content), text: renderText(content) };
}

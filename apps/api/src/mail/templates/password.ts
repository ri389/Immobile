import type { Locale } from "@immobile/shared";
import { renderLayout, renderText, type LayoutContent } from "./layout";

type Copy<T> = Record<Locale, (data: T) => Omit<LayoutContent, "locale"> & { subject: string }>;

function render<T extends { locale: Locale }>(copy: Copy<T>, data: T) {
  const { subject, ...rest } = copy[data.locale](data);
  const content: LayoutContent = { locale: data.locale, ...rest };
  return { subject, html: renderLayout(content), text: renderText(content) };
}

export interface ResetPasswordData {
  locale: Locale;
  displayName: string;
  link: string;
  ttlMinutes: number;
}

function minutesLabel(minutes: number, locale: Locale) {
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    if (locale === "fr") return hours > 1 ? `${hours} heures` : "1 heure";
    return hours > 1 ? `${hours} hours` : "1 hour";
  }
  return `${minutes} minutes`;
}

const RESET: Copy<ResetPasswordData> = {
  fr: ({ displayName, link, ttlMinutes }) => ({
    subject: "Choisissez un nouveau mot de passe",
    preheader: "Votre lien pour réinitialiser le mot de passe de votre compte Immobile.",
    heading: "Réinitialiser votre mot de passe",
    paragraphs: [
      `Bonjour ${displayName},`,
      "Nous avons reçu une demande de réinitialisation du mot de passe de votre compte. Cliquez sur le bouton ci-dessous pour en choisir un nouveau.",
    ],
    button: { label: "Choisir un nouveau mot de passe", url: link },
    notes: [
      `Ce lien est valable ${minutesLabel(ttlMinutes, "fr")} et ne peut servir qu'une fois.`,
      "Vous n'êtes pas à l'origine de cette demande ? Ignorez cet e-mail : votre mot de passe actuel reste valable.",
    ],
    linkHint: "Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :",
  }),
  en: ({ displayName, link, ttlMinutes }) => ({
    subject: "Choose a new password",
    preheader: "Your link to reset the password of your Immobile account.",
    heading: "Reset your password",
    paragraphs: [
      `Hello ${displayName},`,
      "We received a request to reset the password of your account. Click the button below to choose a new one.",
    ],
    button: { label: "Choose a new password", url: link },
    notes: [
      `This link is valid for ${minutesLabel(ttlMinutes, "en")} and can only be used once.`,
      "Didn't ask for this? Ignore this email: your current password still works.",
    ],
    linkHint: "If the button doesn't work, paste this link into your browser:",
  }),
};

export function resetPasswordTemplate(data: ResetPasswordData) {
  return render(RESET, data);
}

export interface PasswordChangedData {
  locale: Locale;
  displayName: string;
  /** Lien vers « Mot de passe oublié », si le changement n'est pas du titulaire. */
  link: string;
}

const CHANGED: Copy<PasswordChangedData> = {
  fr: ({ displayName, link }) => ({
    subject: "Votre mot de passe a été modifié",
    preheader: "Le mot de passe de votre compte Immobile vient d'être changé.",
    heading: "Mot de passe modifié",
    paragraphs: [
      `Bonjour ${displayName},`,
      "Le mot de passe de votre compte Immobile vient d'être changé. Par sécurité, tous vos appareils ont été déconnectés.",
      "Si c'était vous, vous n'avez rien à faire. Sinon, réinitialisez immédiatement votre mot de passe : quelqu'un a peut-être accès à votre messagerie.",
    ],
    button: { label: "Réinitialiser mon mot de passe", url: link },
    notes: ["Immobile ne vous demandera jamais votre mot de passe par téléphone, SMS ou WhatsApp."],
    linkHint: "Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :",
  }),
  en: ({ displayName, link }) => ({
    subject: "Your password has been changed",
    preheader: "The password of your Immobile account has just been changed.",
    heading: "Password changed",
    paragraphs: [
      `Hello ${displayName},`,
      "The password of your Immobile account has just been changed. For your security, all your devices have been signed out.",
      "If this was you, there is nothing to do. If not, reset your password right away: someone may have access to your mailbox.",
    ],
    button: { label: "Reset my password", url: link },
    notes: ["Immobile will never ask for your password by phone, SMS or WhatsApp."],
    linkHint: "If the button doesn't work, paste this link into your browser:",
  }),
};

export function passwordChangedTemplate(data: PasswordChangedData) {
  return render(CHANGED, data);
}

import type { Locale } from "@immobile/shared";
import { renderLayout, renderText, type LayoutContent } from "./layout";

export interface VerifyEmailData {
  locale: Locale;
  displayName: string;
  link: string;
  ttlHours: number;
}

const COPY: Record<Locale, (data: VerifyEmailData) => Omit<LayoutContent, "locale"> & { subject: string }> = {
  fr: ({ displayName, link, ttlHours }) => ({
    subject: "Confirmez votre adresse e-mail",
    preheader: "Un clic pour activer votre compte Immobile.",
    heading: "Confirmez votre adresse e-mail",
    paragraphs: [
      `Bonjour ${displayName},`,
      "Bienvenue sur Immobile. Pour activer votre compte, confirmez votre adresse e-mail en cliquant sur le bouton ci-dessous.",
    ],
    button: { label: "Confirmer mon adresse", url: link },
    notes: [
      `Ce lien est valable ${ttlHours} heures et ne peut servir qu'une fois.`,
      "Vous n'avez pas créé de compte ? Ignorez simplement cet e-mail.",
    ],
    linkHint: "Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :",
  }),
  en: ({ displayName, link, ttlHours }) => ({
    subject: "Confirm your email address",
    preheader: "One click to activate your Immobile account.",
    heading: "Confirm your email address",
    paragraphs: [
      `Hello ${displayName},`,
      "Welcome to Immobile. To activate your account, confirm your email address by clicking the button below.",
    ],
    button: { label: "Confirm my address", url: link },
    notes: [
      `This link is valid for ${ttlHours} hours and can only be used once.`,
      "Didn't create an account? Simply ignore this email.",
    ],
    linkHint: "If the button doesn't work, paste this link into your browser:",
  }),
};

export function verifyEmailTemplate(data: VerifyEmailData) {
  const { subject, ...rest } = COPY[data.locale](data);
  const content: LayoutContent = { locale: data.locale, ...rest };
  return { subject, html: renderLayout(content), text: renderText(content) };
}

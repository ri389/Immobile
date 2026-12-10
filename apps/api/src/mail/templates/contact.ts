import type { Locale } from "@immobile/shared";
import { renderLayout, renderText, type LayoutContent } from "./layout";

export interface ContactMailData {
  name: string;
  email: string;
  topic: string;
  message: string;
  link: string;
}

/** Message transmis à l'équipe (en français) ; « Répondre » écrit directement à l'auteur. */
export function contactReceivedTemplate(data: ContactMailData) {
  const content: LayoutContent = {
    locale: "fr",
    preheader: `${data.topic} — ${data.name}`,
    heading: "Nouveau message de contact",
    paragraphs: [`De : ${data.name} <${data.email}>`, `Sujet : ${data.topic}`, data.message, "Répondez directement à cet e-mail pour écrire à l'expéditeur."],
    button: { label: "Ouvrir Immobile", url: data.link },
    notes: [],
    linkHint: "Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :",
  };
  return { subject: `[Contact] ${data.topic} — ${data.name}`, html: renderLayout(content), text: renderText(content) };
}

const ACK: Record<Locale, (data: ContactMailData) => Omit<LayoutContent, "locale"> & { subject: string }> = {
  fr: ({ topic, link }) => ({
    subject: "Nous avons bien reçu votre message",
    preheader: "L'équipe Immobile vous répond sous deux jours ouvrés.",
    heading: "Merci pour votre message",
    paragraphs: [
      "Bonjour,",
      `Nous avons bien reçu votre message (« ${topic} »). L'équipe Immobile vous répond par e-mail sous deux jours ouvrés.`,
      "Si vous n'êtes pas à l'origine de ce message, ignorez simplement cet e-mail.",
    ],
    button: { label: "Retour sur Immobile", url: link },
    notes: ["Immobile ne vous demandera jamais de mot de passe ni de paiement par téléphone, SMS ou WhatsApp."],
    linkHint: "Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :",
  }),
  en: ({ topic, link }) => ({
    subject: "We have received your message",
    preheader: "The Immobile team replies within two working days.",
    heading: "Thank you for your message",
    paragraphs: [
      "Hello,",
      `We have received your message (“${topic}”). The Immobile team will reply by email within two working days.`,
      "If you did not send this message, simply ignore this email.",
    ],
    button: { label: "Back to Immobile", url: link },
    notes: ["Immobile will never ask for your password or a payment by phone, SMS or WhatsApp."],
    linkHint: "If the button doesn't work, paste this link into your browser:",
  }),
};

/**
 * Accusé de réception envoyé à l'auteur, dans sa langue. Il ne reprend ni le nom ni le message saisis :
 * sinon n'importe qui pourrait faire envoyer son propre texte, signé Immobile, à une adresse de son choix.
 */
export function contactAckTemplate(data: ContactMailData & { locale: Locale }) {
  const { subject, ...rest } = ACK[data.locale](data);
  const content: LayoutContent = { locale: data.locale, ...rest };
  return { subject, html: renderLayout(content), text: renderText(content) };
}

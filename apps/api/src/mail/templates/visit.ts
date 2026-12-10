import { DISPLAY_TIME_ZONE, type Locale } from "@immobile/shared";
import { renderLayout, renderText, type LayoutContent } from "./layout";

type Copy<T> = Record<Locale, (data: T) => Omit<LayoutContent, "locale"> & { subject: string }>;

function render<T extends { locale: Locale }>(copy: Copy<T>, data: T) {
  const { subject, ...rest } = copy[data.locale](data);
  const content: LayoutContent = { locale: data.locale, ...rest };
  return { subject, html: renderLayout(content), text: renderText(content) };
}

const HINT = {
  fr: "Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :",
  en: "If the button doesn't work, paste this link into your browser:",
};

/** Créneau lisible, à l'heure du Bénin : « mardi 9 décembre à 10:00 ». */
export function formatSlot(iso: Date, locale: Locale): string {
  const day = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: DISPLAY_TIME_ZONE,
  }).format(iso);
  const time = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: DISPLAY_TIME_ZONE,
  }).format(iso);
  return locale === "en" ? `${day} at ${time}` : `${day} à ${time}`;
}

export interface VisitMailData {
  locale: Locale;
  displayName: string;
  title: string;
  link: string;
  /** Nom de l'autre partie. */
  other: string;
  slots: string[];
}

const SAFETY = {
  fr: "Ne versez aucune somme avant la visite et la vérification des documents. Venez accompagné et privilégiez la journée.",
  en: "Do not pay anything before the visit and the check of the documents. Come with someone and prefer daytime.",
};

const REQUESTED: Copy<VisitMailData & { message: string | null; hours: number }> = {
  fr: ({ displayName, title, link, other, slots, message, hours }) => ({
    subject: `Demande de visite : ${title}`,
    preheader: `${other} souhaite visiter votre bien. Répondez en un clic.`,
    heading: "Nouvelle demande de visite",
    paragraphs: [
      `Bonjour ${displayName},`,
      `${other} souhaite visiter « ${title} » et propose :`,
      slots.map((slot) => `• ${slot}`).join("\n"),
      ...(message ? [`Son message : « ${message} »`] : []),
      `Acceptez le créneau qui vous convient, proposez-en d'autres ou refusez. Sans réponse sous ${hours} h, la demande expire.`,
    ],
    button: { label: "Répondre à la demande", url: link },
    notes: [],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, other, slots, message, hours }) => ({
    subject: `Visit request: ${title}`,
    preheader: `${other} would like to visit your property. Reply in one click.`,
    heading: "New visit request",
    paragraphs: [
      `Hello ${displayName},`,
      `${other} would like to visit “${title}” and suggests:`,
      slots.map((slot) => `• ${slot}`).join("\n"),
      ...(message ? [`Their message: “${message}”`] : []),
      `Accept the slot that suits you, suggest others or decline. Without a reply within ${hours} h, the request expires.`,
    ],
    button: { label: "Reply to the request", url: link },
    notes: [],
    linkHint: HINT.en,
  }),
};

const ACCEPTED: Copy<VisitMailData & { landmark: string }> = {
  fr: ({ displayName, title, link, other, slots, landmark }) => ({
    subject: `Visite confirmée : ${slots[0]}`,
    preheader: `${other} a accepté votre visite de « ${title} ».`,
    heading: "Votre visite est confirmée",
    paragraphs: [
      `Bonjour ${displayName},`,
      `${other} a accepté votre visite de « ${title} » le ${slots[0]}.`,
      `Repère : ${landmark}`,
      "L'adresse exacte et les coordonnées sont dans votre espace.",
    ],
    button: { label: "Voir l'adresse et les coordonnées", url: link },
    notes: [SAFETY.fr],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, other, slots, landmark }) => ({
    subject: `Visit confirmed: ${slots[0]}`,
    preheader: `${other} accepted your visit to “${title}”.`,
    heading: "Your visit is confirmed",
    paragraphs: [
      `Hello ${displayName},`,
      `${other} accepted your visit to “${title}” on ${slots[0]}.`,
      `Landmark: ${landmark}`,
      "The exact address and contact details are in your space.",
    ],
    button: { label: "See the address and contact details", url: link },
    notes: [SAFETY.en],
    linkHint: HINT.en,
  }),
};

const CONFIRMED_BY_CLIENT: Copy<VisitMailData> = {
  fr: ({ displayName, title, link, other, slots }) => ({
    subject: `Visite confirmée : ${slots[0]}`,
    preheader: `${other} a choisi l'un de vos créneaux.`,
    heading: "Visite confirmée",
    paragraphs: [`Bonjour ${displayName},`, `${other} a choisi votre créneau du ${slots[0]} pour visiter « ${title} ».`],
    button: { label: "Voir mes visites", url: link },
    notes: [SAFETY.fr],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, other, slots }) => ({
    subject: `Visit confirmed: ${slots[0]}`,
    preheader: `${other} picked one of your slots.`,
    heading: "Visit confirmed",
    paragraphs: [`Hello ${displayName},`, `${other} picked your slot on ${slots[0]} to visit “${title}”.`],
    button: { label: "See my visits", url: link },
    notes: [SAFETY.en],
    linkHint: HINT.en,
  }),
};

const RESCHEDULED: Copy<VisitMailData & { message: string | null }> = {
  fr: ({ displayName, title, link, other, slots, message }) => ({
    subject: `Nouveaux créneaux proposés : ${title}`,
    preheader: `${other} vous propose d'autres dates.`,
    heading: "D'autres créneaux vous sont proposés",
    paragraphs: [
      `Bonjour ${displayName},`,
      `${other} ne peut pas aux dates demandées pour « ${title} » et propose :`,
      slots.map((slot) => `• ${slot}`).join("\n"),
      ...(message ? [`Son message : « ${message} »`] : []),
    ],
    button: { label: "Choisir un créneau", url: link },
    notes: [],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, other, slots, message }) => ({
    subject: `New slots suggested: ${title}`,
    preheader: `${other} suggests other dates.`,
    heading: "Other slots are suggested",
    paragraphs: [
      `Hello ${displayName},`,
      `${other} is not available at the requested dates for “${title}” and suggests:`,
      slots.map((slot) => `• ${slot}`).join("\n"),
      ...(message ? [`Their message: “${message}”`] : []),
    ],
    button: { label: "Pick a slot", url: link },
    notes: [],
    linkHint: HINT.en,
  }),
};

const REFUSED: Copy<VisitMailData & { reason: string }> = {
  fr: ({ displayName, title, link, other, reason }) => ({
    subject: `Visite non acceptée : ${title}`,
    preheader: `${other} n'a pas pu accepter votre demande.`,
    heading: "Votre demande de visite n'a pas été acceptée",
    paragraphs: [`Bonjour ${displayName},`, `${other} n'a pas pu accepter votre visite de « ${title} ». Motif :`, reason],
    button: { label: "Voir des biens similaires", url: link },
    notes: [],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, other, reason }) => ({
    subject: `Visit not accepted: ${title}`,
    preheader: `${other} could not accept your request.`,
    heading: "Your visit request was not accepted",
    paragraphs: [`Hello ${displayName},`, `${other} could not accept your visit to “${title}”. Reason:`, reason],
    button: { label: "See similar properties", url: link },
    notes: [],
    linkHint: HINT.en,
  }),
};

const CANCELLED: Copy<VisitMailData & { reason: string; note: string | null }> = {
  fr: ({ displayName, title, link, other, reason, note }) => ({
    subject: `Visite annulée : ${title}`,
    preheader: `${other} a annulé la visite. Motif : ${reason}.`,
    heading: "Visite annulée",
    paragraphs: [`Bonjour ${displayName},`, `${other} a annulé la visite de « ${title} ».`, `Motif : ${reason}`, ...(note ? [`Précision : « ${note} »`] : [])],
    button: { label: "Voir mes visites", url: link },
    notes: [],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, other, reason, note }) => ({
    subject: `Visit cancelled: ${title}`,
    preheader: `${other} cancelled the visit. Reason: ${reason}.`,
    heading: "Visit cancelled",
    paragraphs: [`Hello ${displayName},`, `${other} cancelled the visit to “${title}”.`, `Reason: ${reason}`, ...(note ? [`Details: “${note}”`] : [])],
    button: { label: "See my visits", url: link },
    notes: [],
    linkHint: HINT.en,
  }),
};

export const visitRequestedTemplate = (data: VisitMailData & { message: string | null; hours: number }) => render(REQUESTED, data);
export const visitAcceptedTemplate = (data: VisitMailData & { landmark: string }) => render(ACCEPTED, data);
export const visitConfirmedByClientTemplate = (data: VisitMailData) => render(CONFIRMED_BY_CLIENT, data);
export const visitRescheduledTemplate = (data: VisitMailData & { message: string | null }) => render(RESCHEDULED, data);
export const visitRefusedTemplate = (data: VisitMailData & { reason: string }) => render(REFUSED, data);
export const visitCancelledTemplate = (data: VisitMailData & { reason: string; note: string | null }) => render(CANCELLED, data);

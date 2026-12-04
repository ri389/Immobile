import type { Locale } from "@immobile/shared";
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

export interface ListingMailData {
  locale: Locale;
  displayName: string;
  title: string;
  link: string;
}

const APPROVED: Copy<ListingMailData> = {
  fr: ({ displayName, title, link }) => ({
    subject: "Votre annonce est en ligne",
    preheader: `« ${title} » est maintenant visible sur Immobile.`,
    heading: "Votre annonce est en ligne",
    paragraphs: [`Bonjour ${displayName},`, `Votre annonce « ${title} » a été validée : elle est maintenant visible par tous.`],
    button: { label: "Voir l'annonce", url: link },
    notes: ["Elle restera en ligne 60 jours. Nous vous demanderons de confirmer qu'elle est toujours disponible avant cette date."],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link }) => ({
    subject: "Your listing is live",
    preheader: `“${title}” is now visible on Immobile.`,
    heading: "Your listing is live",
    paragraphs: [`Hello ${displayName},`, `Your listing “${title}” has been approved: it is now visible to everyone.`],
    button: { label: "View the listing", url: link },
    notes: ["It will stay online for 60 days. We will ask you to confirm it is still available before then."],
    linkHint: HINT.en,
  }),
};

const REFUSED: Copy<ListingMailData & { reason: string }> = {
  fr: ({ displayName, title, link, reason }) => ({
    subject: "Votre annonce doit être corrigée",
    preheader: `« ${title} » n'a pas pu être publiée en l'état.`,
    heading: "Votre annonce doit être corrigée",
    paragraphs: [
      `Bonjour ${displayName},`,
      `Votre annonce « ${title} » n'a pas pu être publiée en l'état. Motif indiqué par l'équipe :`,
      reason,
      "Corrigez-la puis soumettez-la de nouveau : elle sera examinée rapidement.",
    ],
    button: { label: "Corriger l'annonce", url: link },
    notes: ["Une question sur cette décision ? Répondez à l'équipe depuis votre espace vendeur."],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, reason }) => ({
    subject: "Your listing needs changes",
    preheader: `“${title}” could not be published as it is.`,
    heading: "Your listing needs changes",
    paragraphs: [
      `Hello ${displayName},`,
      `Your listing “${title}” could not be published as it is. Reason given by the team:`,
      reason,
      "Edit it and submit it again: it will be reviewed quickly.",
    ],
    button: { label: "Edit the listing", url: link },
    notes: ["A question about this decision? Reply to the team from your seller space."],
    linkHint: HINT.en,
  }),
};

const REMINDER: Copy<ListingMailData & { days: number }> = {
  fr: ({ displayName, title, link, days }) => ({
    subject: `Votre annonce expire dans ${days} jours`,
    preheader: "Un clic suffit pour la garder en ligne.",
    heading: "Votre bien est-il toujours disponible ?",
    paragraphs: [
      `Bonjour ${displayName},`,
      `Votre annonce « ${title} » sera retirée dans ${days} jours si vous ne confirmez pas qu'elle est toujours disponible.`,
    ],
    button: { label: "Toujours disponible", url: link },
    notes: ["Un clic la garde en ligne 60 jours de plus. Si le bien est loué ou vendu, indiquez-le depuis votre espace vendeur."],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, days }) => ({
    subject: `Your listing expires in ${days} days`,
    preheader: "One click keeps it online.",
    heading: "Is your property still available?",
    paragraphs: [
      `Hello ${displayName},`,
      `Your listing “${title}” will be taken down in ${days} days unless you confirm it is still available.`,
    ],
    button: { label: "Still available", url: link },
    notes: ["One click keeps it online for 60 more days. If the property is rented or sold, mark it from your seller space."],
    linkHint: HINT.en,
  }),
};

const SUSPENDED: Copy<ListingMailData & { reason: string }> = {
  fr: ({ displayName, title, link, reason }) => ({
    subject: "Votre annonce a été suspendue",
    preheader: `« ${title} » n'est plus visible sur Immobile.`,
    heading: "Votre annonce a été suspendue",
    paragraphs: [
      `Bonjour ${displayName},`,
      `Votre annonce « ${title} » a été suspendue par l'équipe de modération : elle n'est plus visible sur le site. Motif indiqué :`,
      reason,
      "Vous ne pouvez pas la remettre en ligne vous-même. Si le bien est toujours disponible, publiez une nouvelle annonce qui tient compte de ce motif : elle sera examinée rapidement.",
    ],
    button: { label: "Publier une nouvelle annonce", url: link },
    notes: ["Une question sur cette décision ? Répondez à l'équipe depuis votre espace vendeur."],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, reason }) => ({
    subject: "Your listing has been suspended",
    preheader: `“${title}” is no longer visible on Immobile.`,
    heading: "Your listing has been suspended",
    paragraphs: [
      `Hello ${displayName},`,
      `Your listing “${title}” was suspended by the moderation team: it is no longer visible on the site. Reason given:`,
      reason,
      "You cannot put it back online yourself. If the property is still available, publish a new listing that takes this reason into account: it will be reviewed quickly.",
    ],
    button: { label: "Publish a new listing", url: link },
    notes: ["A question about this decision? Reply to the team from your seller space."],
    linkHint: HINT.en,
  }),
};

const REMOVED: Copy<ListingMailData & { reason: string }> = {
  fr: ({ displayName, title, link, reason }) => ({
    subject: "Votre annonce a été supprimée",
    preheader: `« ${title} » a été retirée d'Immobile par l'équipe de modération.`,
    heading: "Votre annonce a été supprimée",
    paragraphs: [
      `Bonjour ${displayName},`,
      `Votre annonce « ${title} » a été supprimée par l'équipe de modération. Motif indiqué :`,
      reason,
    ],
    button: { label: "Mon espace vendeur", url: link },
    notes: ["Une question sur cette décision ? Répondez à l'équipe depuis votre espace vendeur."],
    linkHint: HINT.fr,
  }),
  en: ({ displayName, title, link, reason }) => ({
    subject: "Your listing has been removed",
    preheader: `“${title}” was removed from Immobile by the moderation team.`,
    heading: "Your listing has been removed",
    paragraphs: [`Hello ${displayName},`, `Your listing “${title}” was removed by the moderation team. Reason given:`, reason],
    button: { label: "My seller space", url: link },
    notes: ["A question about this decision? Reply to the team from your seller space."],
    linkHint: HINT.en,
  }),
};

export const listingApprovedTemplate = (data: ListingMailData) => render(APPROVED, data);
export const listingRefusedTemplate = (data: ListingMailData & { reason: string }) => render(REFUSED, data);
export const listingReminderTemplate = (data: ListingMailData & { days: number }) => render(REMINDER, data);
export const listingRemovedTemplate = (data: ListingMailData & { reason: string }) => render(REMOVED, data);
export const listingSuspendedTemplate = (data: ListingMailData & { reason: string }) => render(SUSPENDED, data);

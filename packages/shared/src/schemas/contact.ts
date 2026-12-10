import { z } from "zod";

/** Sujets proposés dans le formulaire de contact ; ils orientent le message vers la bonne personne. */
export const CONTACT_TOPICS = ["general", "report", "account", "seller", "partnership", "other"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const CONTACT_TOPIC_LABELS: Record<ContactTopic, { fr: string; en: string }> = {
  general: { fr: "Question générale", en: "General question" },
  report: { fr: "Signaler une annonce ou une tentative d’arnaque", en: "Report a listing or a scam attempt" },
  account: { fr: "Mon compte, connexion", en: "My account, signing in" },
  seller: { fr: "Publier ou gérer une annonce", en: "Publishing or managing a listing" },
  partnership: { fr: "Presse et partenariats", en: "Press and partnerships" },
  other: { fr: "Autre sujet", en: "Something else" },
};

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Indiquez votre nom.").max(80),
  email: z.email("Adresse e-mail invalide.").trim().toLowerCase().max(254),
  topic: z.enum(CONTACT_TOPICS, "Choisissez un sujet."),
  message: z.string().trim().min(20, "Votre message doit faire au moins 20 caractères.").max(2000),
  locale: z.enum(["fr", "en"]).default("fr"),
  /** Champ piège invisible : rempli uniquement par les robots. */
  website: z.string().max(200).optional(),
});
export type ContactInput = z.infer<typeof contactSchema>;

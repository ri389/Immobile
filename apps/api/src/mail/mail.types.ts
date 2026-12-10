export interface MailAddress {
  email: string;
  name?: string;
}

/** Un e-mail prêt à partir : toujours une version HTML et une version texte. */
export interface MailMessage {
  to: MailAddress;
  subject: string;
  html: string;
  text: string;
  /** Adresse utilisée quand on clique sur « Répondre » (ex. l'auteur d'un message de contact). */
  replyTo?: MailAddress;
  /** Étiquettes Brevo, utiles pour filtrer les statistiques (ex. « signup »). */
  tags?: string[];
}

export interface SentMail {
  /** Identifiant renvoyé par le fournisseur, ou généré localement par la console. */
  messageId: string;
}

/** Moyen d'envoi interchangeable : Brevo en production, console en développement. */
export interface MailTransport {
  send(message: MailMessage, from: MailAddress): Promise<SentMail>;
}

export const MAIL_TRANSPORT = Symbol("MAIL_TRANSPORT");

export class MailDeliveryError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "MailDeliveryError";
  }
}

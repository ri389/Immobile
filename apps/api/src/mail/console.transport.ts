import { randomUUID } from "node:crypto";
import { Logger } from "@nestjs/common";
import type { MailAddress, MailMessage, MailTransport, SentMail } from "./mail.types";

/** Développement et tests : n'envoie rien, affiche l'e-mail (version texte) dans le terminal. */
export class ConsoleTransport implements MailTransport {
  private readonly logger = new Logger("Mail");

  async send(message: MailMessage, from: MailAddress): Promise<SentMail> {
    const messageId = `<console-${randomUUID()}@immobile.local>`;
    this.logger.log(
      [
        `E-mail non envoyé (MAIL_TRANSPORT=console)`,
        `De : ${from.name ?? ""} <${from.email}>`,
        `À : ${message.to.name ?? ""} <${message.to.email}>`,
        ...(message.replyTo ? [`Répondre à : ${message.replyTo.email}`] : []),
        `Objet : ${message.subject}`,
        "",
        message.text,
      ].join("\n"),
    );
    return { messageId };
  }
}

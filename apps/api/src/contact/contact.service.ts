import { Inject, Injectable, Logger } from "@nestjs/common";
import { CONTACT_TOPIC_LABELS, type ContactInput } from "@immobile/shared";
import { DATABASE, type Database } from "../database/database.module";
import { contactMessages } from "../database/schema";
import { MailService } from "../mail/mail.service";

/** Formulaire de contact : le message est enregistré, transmis à l'équipe, et son auteur reçoit un accusé. */
@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly mail: MailService,
  ) {}

  async send(input: ContactInput, userId: string | null): Promise<{ received: true }> {
    // Champ piège rempli : un robot. On répond comme d'habitude, sans rien enregistrer ni envoyer.
    if (input.website) return { received: true };

    await this.db.insert(contactMessages).values({
      userId,
      name: input.name,
      email: input.email,
      topic: input.topic,
      message: input.message,
      locale: input.locale,
    });
    try {
      await this.mail.sendContact({ ...input, topic: CONTACT_TOPIC_LABELS[input.topic] });
    } catch (error) {
      // Le message reste en base : l'équipe le retrouvera même si l'e-mail n'est pas parti.
      this.logger.error(`E-mail de contact non envoyé : ${(error as Error).message}`);
    }
    return { received: true };
  }
}

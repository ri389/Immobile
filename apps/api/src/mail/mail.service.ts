import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Locale } from "@immobile/shared";
import { ENV, type Env } from "../config/env";
import { MAIL_TRANSPORT, type MailAddress, type MailTransport, type SentMail } from "./mail.types";
import { accountLockedTemplate } from "./templates/account-locked";
import { contactAckTemplate, contactReceivedTemplate } from "./templates/contact";
import {
  listingApprovedTemplate,
  listingRefusedTemplate,
  listingReminderTemplate,
  listingRemovedTemplate,
  listingSuspendedTemplate,
} from "./templates/listing";
import { passwordChangedTemplate, resetPasswordTemplate } from "./templates/password";
import { verifyEmailTemplate } from "./templates/verify-email";
import {
  visitAcceptedTemplate,
  visitCancelledTemplate,
  visitConfirmedByClientTemplate,
  visitRefusedTemplate,
  visitRequestedTemplate,
  visitRescheduledTemplate,
  type VisitMailData,
} from "./templates/visit";

/** E-mail lié à une demande de visite. */
export type VisitMail = VisitMailData & { to: MailAddress };

/** Destinataire d'un e-mail lié à une annonce. */
export interface ListingMailRecipient {
  to: MailAddress;
  displayName: string;
  locale: Locale;
  title: string;
}

export interface ResetPasswordMail {
  to: MailAddress;
  displayName: string;
  locale: Locale;
  /** Jeton en clair, uniquement transmis dans le lien. */
  token: string;
}

export interface PasswordChangedMail {
  to: MailAddress;
  displayName: string;
  locale: Locale;
}

export interface AccountLockedMail {
  to: MailAddress;
  displayName: string;
  locale: Locale;
  lockedMinutes: number;
  failedAttempts: number;
}

export interface VerifyEmailMail {
  to: MailAddress;
  displayName: string;
  locale: Locale;
  /** Jeton en clair, uniquement transmis dans le lien. */
  token: string;
}

/** Point d'entrée unique pour tous les e-mails de la plateforme. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly from: MailAddress;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
  ) {
    this.from = { email: env.MAIL_FROM_EMAIL, name: env.MAIL_FROM_NAME };
  }

  /** Lien vers une page du site, dans la langue du destinataire. */
  siteLink(locale: Locale, path: string, query: Record<string, string> = {}): string {
    const url = new URL(`/${locale}${path}`, this.env.WEB_ORIGIN);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    return url.toString();
  }

  async sendVerifyEmail(mail: VerifyEmailMail): Promise<SentMail> {
    const content = verifyEmailTemplate({
      locale: mail.locale,
      displayName: mail.displayName,
      link: this.siteLink(mail.locale, "/inscription/verification", {
        token: mail.token,
      }),
      ttlHours: this.env.EMAIL_VERIFY_TTL_HOURS,
    });
    const sent = await this.transport.send({ to: mail.to, ...content, tags: ["signup"] }, this.from);
    this.logger.log(`E-mail de confirmation envoyé (${sent.messageId}).`);
    return sent;
  }

  async sendResetPassword(mail: ResetPasswordMail): Promise<SentMail> {
    const content = resetPasswordTemplate({
      locale: mail.locale,
      displayName: mail.displayName,
      link: this.siteLink(mail.locale, "/mot-de-passe-oublie/nouveau", {
        token: mail.token,
      }),
      ttlMinutes: this.env.RESET_PASSWORD_TTL_MINUTES,
    });
    const sent = await this.transport.send({ to: mail.to, ...content, tags: ["password-reset"] }, this.from);
    this.logger.log(`Lien de réinitialisation envoyé (${sent.messageId}).`);
    return sent;
  }

  /** Confirmation de sécurité après un changement de mot de passe. */
  async sendPasswordChanged(mail: PasswordChangedMail): Promise<SentMail> {
    const content = passwordChangedTemplate({
      locale: mail.locale,
      displayName: mail.displayName,
      link: this.siteLink(mail.locale, "/mot-de-passe-oublie"),
    });
    const sent = await this.transport.send({ to: mail.to, ...content, tags: ["security", "password-changed"] }, this.from);
    this.logger.log(`Confirmation de changement de mot de passe envoyée (${sent.messageId}).`);
    return sent;
  }

  /** Annonce validée par la modération (M11). */
  async sendListingApproved(mail: ListingMailRecipient & { slug: string }): Promise<SentMail> {
    const content = listingApprovedTemplate({
      ...mail,
      link: this.siteLink(mail.locale, `/annonce/${mail.slug}`),
    });
    return this.transport.send({ to: mail.to, ...content, tags: ["listing", "listing-approved"] }, this.from);
  }

  /** Annonce refusée, avec le motif (M11). */
  async sendListingRefused(mail: ListingMailRecipient & { listingId: string; reason: string }): Promise<SentMail> {
    const content = listingRefusedTemplate({
      ...mail,
      link: this.siteLink(mail.locale, `/vendeur/annonces/${mail.listingId}`),
    });
    return this.transport.send({ to: mail.to, ...content, tags: ["listing", "listing-refused"] }, this.from);
  }

  /** Annonce suspendue par la modération : motif, et invitation à publier une nouvelle annonce (M15). */
  async sendListingSuspended(mail: ListingMailRecipient & { reason: string }): Promise<SentMail> {
    const content = listingSuspendedTemplate({
      ...mail,
      link: this.siteLink(mail.locale, "/vendeur/annonces/nouvelle"),
    });
    return this.transport.send({ to: mail.to, ...content, tags: ["listing", "listing-suspended"] }, this.from);
  }

  /** Annonce supprimée par la modération, avec le motif (M15). */
  async sendListingRemoved(mail: ListingMailRecipient & { reason: string }): Promise<SentMail> {
    const content = listingRemovedTemplate({
      ...mail,
      link: this.siteLink(mail.locale, "/vendeur"),
    });
    return this.transport.send({ to: mail.to, ...content, tags: ["listing", "listing-removed"] }, this.from);
  }

  /** Rappel avant expiration, avec le lien « Toujours disponible » (RG-ANN-03). */
  async sendListingReminder(mail: ListingMailRecipient & { days: number; confirmUrl: string }): Promise<SentMail> {
    const content = listingReminderTemplate({ ...mail, link: mail.confirmUrl });
    return this.transport.send({ to: mail.to, ...content, tags: ["listing", "listing-expiry-reminder"] }, this.from);
  }

  /** Demandes de visite (M10, M11) : un e-mail à chaque étape, à l'autre partie. */
  private sendVisit(mail: VisitMail, content: { subject: string; html: string; text: string }, tag: string): Promise<SentMail> {
    return this.transport.send({ to: mail.to, ...content, tags: ["visit", tag] }, this.from);
  }

  sendVisitRequested(mail: VisitMail & { message: string | null; hours: number }) {
    return this.sendVisit(mail, visitRequestedTemplate(mail), "visit-requested");
  }

  sendVisitAccepted(mail: VisitMail & { landmark: string }) {
    return this.sendVisit(mail, visitAcceptedTemplate(mail), "visit-accepted");
  }

  sendVisitConfirmedByClient(mail: VisitMail) {
    return this.sendVisit(mail, visitConfirmedByClientTemplate(mail), "visit-confirmed");
  }

  sendVisitRescheduled(mail: VisitMail & { message: string | null }) {
    return this.sendVisit(mail, visitRescheduledTemplate(mail), "visit-rescheduled");
  }

  sendVisitRefused(mail: VisitMail & { reason: string }) {
    return this.sendVisit(mail, visitRefusedTemplate(mail), "visit-refused");
  }

  /** Formulaire de contact : message à l'équipe (réponse directe à l'auteur) et accusé de réception. */
  async sendContact(mail: { name: string; email: string; topic: { fr: string; en: string }; message: string; locale: Locale }) {
    const base = { name: mail.name, email: mail.email, message: mail.message };
    await this.transport.send(
      {
        to: { email: this.env.CONTACT_INBOX_EMAIL, name: "Équipe Immobile" },
        replyTo: { email: mail.email, name: mail.name },
        ...contactReceivedTemplate({ ...base, topic: mail.topic.fr, link: this.siteLink("fr", "/admin") }),
        tags: ["contact"],
      },
      this.from,
    );
    await this.transport.send(
      {
        to: { email: mail.email, name: mail.name },
        ...contactAckTemplate({ ...base, locale: mail.locale, topic: mail.topic[mail.locale], link: this.siteLink(mail.locale, "/") }),
        tags: ["contact-ack"],
      },
      this.from,
    );
  }

  sendVisitCancelled(mail: VisitMail & { reason: string; note: string | null }) {
    return this.sendVisit(mail, visitCancelledTemplate(mail), "visit-cancelled");
  }

  /** Alerte de sécurité après plusieurs échecs de connexion (RG-AUT-02). */
  async sendAccountLocked(mail: AccountLockedMail): Promise<SentMail> {
    const content = accountLockedTemplate({
      locale: mail.locale,
      displayName: mail.displayName,
      link: this.siteLink(mail.locale, "/mot-de-passe-oublie"),
      lockedMinutes: mail.lockedMinutes,
      failedAttempts: mail.failedAttempts,
    });
    const sent = await this.transport.send({ to: mail.to, ...content, tags: ["security", "account-locked"] }, this.from);
    this.logger.log(`Alerte de blocage envoyée (${sent.messageId}).`);
    return sent;
  }
}

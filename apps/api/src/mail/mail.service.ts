import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Locale } from "@immobile/shared";
import { ENV, type Env } from "../config/env";
import { MAIL_TRANSPORT, type MailAddress, type MailTransport, type SentMail } from "./mail.types";
import { accountLockedTemplate } from "./templates/account-locked";
import { passwordChangedTemplate, resetPasswordTemplate } from "./templates/password";
import { verifyEmailTemplate } from "./templates/verify-email";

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
      link: this.siteLink(mail.locale, "/inscription/verification", { token: mail.token }),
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
      link: this.siteLink(mail.locale, "/mot-de-passe-oublie/nouveau", { token: mail.token }),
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
    const sent = await this.transport.send(
      { to: mail.to, ...content, tags: ["security", "password-changed"] },
      this.from,
    );
    this.logger.log(`Confirmation de changement de mot de passe envoyée (${sent.messageId}).`);
    return sent;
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

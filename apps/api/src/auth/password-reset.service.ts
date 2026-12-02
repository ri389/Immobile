import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { ENV, type Env } from "../config/env";
import { DATABASE, type Database } from "../database/database.module";
import { profiles, users } from "../database/schema";
import { EmailTokensService } from "../email-tokens/email-tokens.service";
import { MailService } from "../mail/mail.service";
import { hashPassword, isCommonPassword } from "./password";
import { SessionsService } from "./sessions.service";

const HOUR_MS = 3_600_000;
/** Liens de réinitialisation envoyés au plus par heure et par compte. */
export const RESET_LIMIT_PER_HOUR = 3;

/** Mot de passe oublié : lien à usage unique valable 1 h (section 7.1, point 3). */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DATABASE) private readonly db: Database,
    private readonly tokens: EmailTokensService,
    private readonly mail: MailService,
    private readonly sessions: SessionsService,
  ) {}

  private async findAccount(where: ReturnType<typeof eq>) {
    const [account] = await this.db
      .select({
        id: users.id,
        email: users.email,
        locale: users.locale,
        displayName: profiles.displayName,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(and(where, isNull(users.deletedAt), ne(users.status, "deleted")));
    if (!account) return null;
    return { ...account, displayName: account.displayName ?? account.email.split("@")[0]! };
  }

  /**
   * Envoie un lien si un compte correspond. L'appelant répond toujours de la même façon,
   * que le compte existe ou non. Renvoie true si un e-mail est réellement parti.
   */
  async requestReset(email: string): Promise<boolean> {
    const account = await this.findAccount(eq(users.email, email.toLowerCase()));
    if (!account) return false;

    const sentLastHour = await this.tokens.countIssuedSince(
      account.id,
      "reset_password",
      new Date(Date.now() - HOUR_MS),
    );
    if (sentLastHour >= RESET_LIMIT_PER_HOUR) return false;

    const token = await this.tokens.issue(account.id, "reset_password", this.env.RESET_PASSWORD_TTL_MINUTES * 60_000);
    await this.mail.sendResetPassword({
      to: { email: account.email, name: account.displayName },
      displayName: account.displayName,
      locale: account.locale,
      token,
    });
    return true;
  }

  /** Le site vérifie le lien à l'ouverture de la page, avant de montrer le formulaire. */
  isTokenValid(token: string): Promise<boolean> {
    return this.tokens.isValid(token, "reset_password");
  }

  /**
   * Remplace le mot de passe. Le lien prouvant l'accès à la messagerie, il confirme aussi
   * l'adresse et lève un blocage de connexion. Toutes les sessions sont fermées.
   * Renvoie false si le lien est invalide, expiré ou déjà utilisé.
   */
  async resetPassword(token: string, password: string): Promise<boolean> {
    if (isCommonPassword(password)) {
      throw new BadRequestException({
        statusCode: 400,
        error: "Bad Request",
        code: "password_too_common",
        message: "Ce mot de passe est trop courant. Choisissez-en un autre.",
        issues: [{ path: "password", message: "Mot de passe trop courant." }],
      });
    }
    const passwordHash = await hashPassword(password);
    const consumed = await this.tokens.consume(token, "reset_password");
    if (!consumed) return false;

    await this.db
      .update(users)
      .set({
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
        emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
        status: sql`case when ${users.status} = 'pending' then 'active'::user_status else ${users.status} end`,
      })
      .where(eq(users.id, consumed.userId));
    await this.sessions.revokeAllForUser(consumed.userId);

    const account = await this.findAccount(eq(users.id, consumed.userId));
    if (account) {
      await this.mail
        .sendPasswordChanged({
          to: { email: account.email, name: account.displayName },
          displayName: account.displayName,
          locale: account.locale,
        })
        .catch((error: unknown) => {
          this.logger.error(`Échec de l'envoi de la confirmation : ${(error as Error).message}`);
        });
    }
    return true;
  }
}

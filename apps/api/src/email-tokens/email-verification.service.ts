import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
import { ENV, type Env } from "../config/env";
import { DATABASE, type Database } from "../database/database.module";
import { profiles, users } from "../database/schema";
import { MailService } from "../mail/mail.service";
import { EmailTokensService } from "./email-tokens.service";

const HOUR_MS = 3_600_000;
/** Envois du lien de confirmation autorisés par heure et par compte (inscription comprise). */
export const RESEND_LIMIT_PER_HOUR = 3;

/** Confirmation de l'adresse e-mail après l'inscription. */
@Injectable()
export class EmailVerificationService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DATABASE) private readonly db: Database,
    private readonly tokens: EmailTokensService,
    private readonly mail: MailService,
  ) {}

  /** Envoie (ou renvoie) le lien de confirmation. Sans effet si l'adresse est déjà confirmée. */
  async sendVerification(userId: string): Promise<void> {
    const [user] = await this.db
      .select({
        email: users.email,
        locale: users.locale,
        emailVerifiedAt: users.emailVerifiedAt,
        displayName: profiles.displayName,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!user) throw new NotFoundException("Utilisateur introuvable.");
    if (user.emailVerifiedAt) return;

    const token = await this.tokens.issue(userId, "verify_email", this.env.EMAIL_VERIFY_TTL_HOURS * HOUR_MS);
    const displayName = user.displayName ?? user.email.split("@")[0]!;
    await this.mail.sendVerifyEmail({
      to: { email: user.email, name: displayName },
      displayName,
      locale: user.locale,
      token,
    });
  }

  /**
   * Renvoi demandé depuis le site, à partir de l'adresse saisie (section 7.1 : limité à 3 par heure).
   * Ne révèle jamais si un compte existe : l'appelant répond toujours de la même façon.
   * Renvoie true si un e-mail est réellement parti (utile aux journaux et aux tests).
   */
  async resendByEmail(email: string): Promise<boolean> {
    const [user] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.email, email.toLowerCase()),
          eq(users.status, "pending"),
          isNull(users.emailVerifiedAt),
          isNull(users.deletedAt),
        ),
      );
    if (!user) return false;

    const sentLastHour = await this.tokens.countIssuedSince(
      user.id,
      "verify_email",
      new Date(Date.now() - HOUR_MS),
    );
    if (sentLastHour >= RESEND_LIMIT_PER_HOUR) return false;

    await this.sendVerification(user.id);
    return true;
  }

  /** Valide le lien : confirme l'adresse et active un compte en attente. Renvoie false si le lien est invalide. */
  async confirm(token: string): Promise<boolean> {
    const consumed = await this.tokens.consume(token, "verify_email");
    if (!consumed) return false;
    await this.db
      .update(users)
      .set({
        emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
        status: sql`case when ${users.status} = 'pending' then 'active'::user_status else ${users.status} end`,
      })
      .where(eq(users.id, consumed.userId));
    return true;
  }
}

import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import {
  DEFAULT_SETTINGS,
  LEGAL_DOCUMENTS_VERSION,
  type LoginInput,
  type RegisterInput,
} from "@immobile/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { DATABASE, type Database } from "../database/database.module";
import { consents, profiles, roles, userRoles, users } from "../database/schema";
import { EmailVerificationService } from "../email-tokens/email-verification.service";
import { MailService } from "../mail/mail.service";
import { hashPassword, isCommonPassword, verifyPassword } from "./password";
import { SessionsService, type IssuedTokens } from "./sessions.service";

/** Échecs consécutifs avant blocage (RG-AUT-02, paramètre auth.maxFailedLogins). */
export const MAX_FAILED_LOGINS = DEFAULT_SETTINGS["auth.maxFailedLogins"];
const FIRST_LOCK_MINUTES = 15;
/** Plafond du doublement : 15 min × 2⁶ = 16 h. */
const MAX_LOCK_DOUBLINGS = 6;

/** Durée du blocage pour le n-ième échec consécutif : 15 min, puis 30, 60… (RG-AUT-02). */
export function lockMinutesFor(failedCount: number): number {
  if (failedCount < MAX_FAILED_LOGINS) return 0;
  return FIRST_LOCK_MINUTES * 2 ** Math.min(failedCount - MAX_FAILED_LOGINS, MAX_LOCK_DOUBLINGS);
}

export type LoginOutcome =
  | { kind: "ok"; tokens: IssuedTokens }
  | { kind: "invalid_credentials" }
  | { kind: "locked"; retryAfterSeconds: number }
  | { kind: "email_not_verified" }
  | { kind: "suspended" };

let dummyHash: Promise<string> | undefined;
/** Empreinte factice : un e-mail inconnu prend autant de temps qu'un mauvais mot de passe. */
function getDummyHash() {
  dummyHash ??= hashPassword("compte-inexistant-mot-de-passe-factice");
  return dummyHash;
}

/** Inscription et confirmation d'adresse (M1, section 7.1). */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly verification: EmailVerificationService,
    private readonly sessions: SessionsService,
    private readonly mail: MailService,
  ) {}

  /**
   * Crée un compte en attente et envoie le lien de confirmation.
   * Si l'adresse est déjà prise, rien n'est créé et l'appelant répond comme pour une
   * inscription réussie (message neutre, RG-AUT-03). Renvoie true si un compte a été créé.
   */
  async register(input: RegisterInput): Promise<boolean> {
    if (isCommonPassword(input.password)) {
      throw new BadRequestException({
        statusCode: 400,
        error: "Bad Request",
        code: "password_too_common",
        message: "Ce mot de passe est trop courant. Choisissez-en un autre.",
        issues: [{ path: "password", message: "Mot de passe trop courant." }],
      });
    }

    // Hachage fait dans tous les cas : le temps de réponse ne trahit pas l'existence du compte.
    const passwordHash = await hashPassword(input.password);

    const userId = await this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email: input.email, passwordHash, locale: input.locale, status: "pending" })
        .onConflictDoNothing()
        .returning({ id: users.id });
      if (!user) return null;

      await tx.insert(profiles).values({ userId: user.id, displayName: input.displayName });
      const [client] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.code, "client"));
      if (!client) throw new Error("Rôle « client » absent : lancez pnpm db:seed.");
      await tx.insert(userRoles).values({ userId: user.id, roleId: client.id });
      await tx.insert(consents).values([
        { userId: user.id, kind: "terms", version: LEGAL_DOCUMENTS_VERSION },
        { userId: user.id, kind: "privacy", version: LEGAL_DOCUMENTS_VERSION },
      ]);
      return user.id;
    });

    if (!userId) {
      this.logger.log("Inscription avec une adresse déjà utilisée : aucune action.");
      return false;
    }

    try {
      await this.verification.sendVerification(userId);
    } catch (error) {
      // Le compte existe : l'utilisateur pourra redemander le lien depuis le site.
      this.logger.error(`Échec de l'envoi du lien de confirmation : ${(error as Error).message}`);
    }
    return true;
  }

  /** Connexion par e-mail et mot de passe (section 7.1, RG-AUT-02 et RG-AUT-04). */
  async login(input: LoginInput, context: { userAgent?: string; ip?: string }): Promise<LoginOutcome> {
    const [user] = await this.db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
        status: users.status,
        emailVerifiedAt: users.emailVerifiedAt,
        lockedUntil: users.lockedUntil,
      })
      .from(users)
      .where(and(eq(users.email, input.email), isNull(users.deletedAt)));

    if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      return { kind: "locked", retryAfterSeconds: Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000) };
    }

    const passwordOk = await verifyPassword(user?.passwordHash ?? (await getDummyHash()), input.password).catch(
      () => false,
    );
    if (!user || user.status === "deleted") return { kind: "invalid_credentials" };
    if (!passwordOk) return this.recordFailure(user.id);

    await this.db
      .update(users)
      .set({ failedLoginCount: 0, lockedUntil: null })
      .where(eq(users.id, user.id));

    if (user.status === "suspended") return { kind: "suspended" };
    if (user.status === "pending" || !user.emailVerifiedAt) {
      // Tentative de connexion d'un compte non confirmé : renvoi du lien (limité à 3 par heure).
      await this.verification.resendByEmail(input.email).catch((error: unknown) => {
        this.logger.error(`Échec du renvoi du lien de confirmation : ${(error as Error).message}`);
      });
      return { kind: "email_not_verified" };
    }

    const sessionUser = await this.sessions.loadUser(user.id);
    if (!sessionUser) return { kind: "invalid_credentials" };
    await this.db.update(users).set({ lastLoginAt: sql`now()` }).where(eq(users.id, user.id));
    return { kind: "ok", tokens: await this.sessions.create(sessionUser, { remember: input.remember, ...context }) };
  }

  /** Compte l'échec ; à partir du 5e, bloque la connexion et prévient le titulaire par e-mail. */
  private async recordFailure(userId: string): Promise<LoginOutcome> {
    const [row] = await this.db
      .update(users)
      .set({ failedLoginCount: sql`${users.failedLoginCount} + 1` })
      .where(eq(users.id, userId))
      .returning({ failedLoginCount: users.failedLoginCount, email: users.email, locale: users.locale });
    const failed = row!.failedLoginCount;
    const minutes = lockMinutesFor(failed);
    if (minutes === 0) return { kind: "invalid_credentials" };

    await this.db
      .update(users)
      .set({ lockedUntil: new Date(Date.now() + minutes * 60_000) })
      .where(eq(users.id, userId));
    const [profile] = await this.db
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userId, userId));
    const displayName = profile?.displayName ?? row!.email.split("@")[0]!;
    await this.mail
      .sendAccountLocked({
        to: { email: row!.email, name: displayName },
        displayName,
        locale: row!.locale,
        lockedMinutes: minutes,
        failedAttempts: failed,
      })
      .catch((error: unknown) => {
        this.logger.error(`Échec de l'envoi de l'alerte de blocage : ${(error as Error).message}`);
      });
    return { kind: "locked", retryAfterSeconds: minutes * 60 };
  }
}

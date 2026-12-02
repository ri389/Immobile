import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import { LEGAL_DOCUMENTS_VERSION, type RegisterInput } from "@immobile/shared";
import { eq } from "drizzle-orm";
import { DATABASE, type Database } from "../database/database.module";
import { consents, profiles, roles, userRoles, users } from "../database/schema";
import { EmailVerificationService } from "../email-tokens/email-verification.service";
import { hashPassword, isCommonPassword } from "./password";

/** Inscription et confirmation d'adresse (M1, section 7.1). */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly verification: EmailVerificationService,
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
}

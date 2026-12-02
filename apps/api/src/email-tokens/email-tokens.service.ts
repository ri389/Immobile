import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { EmailTokenPurpose } from "@immobile/shared";
import { and, count, eq, gt, gte, isNull, sql } from "drizzle-orm";
import { DATABASE, type Database } from "../database/database.module";
import { emailTokens } from "../database/schema";

/** Empreinte stockée en base : le jeton en clair n'existe que dans l'e-mail. */
export function hashEmailToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Jetons à usage unique envoyés par e-mail (table email_tokens). */
@Injectable()
export class EmailTokensService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /**
   * Crée un jeton et renvoie sa valeur en clair (à mettre dans le lien).
   * Les jetons encore valides du même usage sont annulés : seul le dernier lien envoyé fonctionne.
   */
  async issue(userId: string, purpose: EmailTokenPurpose, ttlMs: number): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await this.db.transaction(async (tx) => {
      await tx
        .update(emailTokens)
        .set({ usedAt: sql`now()` })
        .where(
          and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose), isNull(emailTokens.usedAt)),
        );
      await tx.insert(emailTokens).values({
        userId,
        purpose,
        tokenHash: hashEmailToken(token),
        expiresAt: new Date(Date.now() + ttlMs),
      });
    });
    return token;
  }

  /** Indique si un jeton est encore utilisable, sans le consommer (pour afficher le formulaire ou non). */
  async isValid(token: string, purpose: EmailTokenPurpose): Promise<boolean> {
    const [row] = await this.db
      .select({ id: emailTokens.id })
      .from(emailTokens)
      .where(
        and(
          eq(emailTokens.tokenHash, hashEmailToken(token)),
          eq(emailTokens.purpose, purpose),
          isNull(emailTokens.usedAt),
          gt(emailTokens.expiresAt, sql`now()`),
        ),
      );
    return Boolean(row);
  }

  /** Nombre de jetons émis depuis une date, pour plafonner les renvois. */
  async countIssuedSince(userId: string, purpose: EmailTokenPurpose, since: Date): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(emailTokens)
      .where(
        and(
          eq(emailTokens.userId, userId),
          eq(emailTokens.purpose, purpose),
          gte(emailTokens.createdAt, since),
        ),
      );
    return row?.total ?? 0;
  }

  /**
   * Consomme un jeton en une seule requête : deux clics simultanés ne peuvent pas l'utiliser deux fois.
   * Renvoie l'utilisateur concerné, ou null si le jeton est inconnu, expiré ou déjà utilisé.
   */
  async consume(token: string, purpose: EmailTokenPurpose): Promise<{ userId: string } | null> {
    const [row] = await this.db
      .update(emailTokens)
      .set({ usedAt: sql`now()` })
      .where(
        and(
          eq(emailTokens.tokenHash, hashEmailToken(token)),
          eq(emailTokens.purpose, purpose),
          isNull(emailTokens.usedAt),
          gt(emailTokens.expiresAt, sql`now()`),
        ),
      )
      .returning({ userId: emailTokens.userId });
    return row ?? null;
  }
}

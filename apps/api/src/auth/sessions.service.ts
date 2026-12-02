import { timingSafeEqual } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { DeviceSession, SessionUser } from "@immobile/shared";
import { and, desc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { authSecret, ENV, type Env } from "../config/env";
import { DATABASE, type Database } from "../database/database.module";
import { profiles, roles, sessions, userRoles, users } from "../database/schema";
import {
  formatRefreshToken,
  hashRefreshSecret,
  newRefreshSecret,
  parseRefreshToken,
  signAccessToken,
} from "./tokens";

/** Délai pendant lequel l'avant-dernier jeton reste accepté après une rotation (onglets simultanés). */
export const ROTATION_GRACE_MS = 60_000;

export interface IssuedTokens {
  access: string;
  /** Absent quand le jeton de renouvellement n'a pas changé (délai de grâce). */
  refresh?: string;
  refreshExpiresAt: Date;
  remember: boolean;
  user: SessionUser;
}

export type RefreshOutcome = { ok: true; tokens: IssuedTokens } | { ok: false; reason: "missing" | "invalid" | "replayed" };

function sameHash(a: string, b: string | null): boolean {
  if (!b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Sessions par appareil, jetons de renouvellement tournants stockés hachés (section 17.1). */
@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DATABASE) private readonly db: Database,
  ) {}

  private lifetimeMs(remember: boolean) {
    return remember ? this.env.SESSION_REMEMBER_DAYS * 86_400_000 : this.env.SESSION_SHORT_HOURS * 3_600_000;
  }

  /** Profil public et rôles de l'utilisateur, tels que le site les affiche. */
  async loadUser(userId: string): Promise<SessionUser | null> {
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        locale: users.locale,
        status: users.status,
        displayName: profiles.displayName,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!row || row.status !== "active") return null;
    const userRoleRows = await this.db
      .select({ code: roles.code })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, userId));
    return {
      id: row.id,
      email: row.email,
      locale: row.locale,
      displayName: row.displayName ?? row.email.split("@")[0]!,
      roles: userRoleRows.map((r) => r.code).sort(),
    };
  }

  private accessFor(user: SessionUser, sessionId: string) {
    return signAccessToken(
      { sub: user.id, sid: sessionId, roles: user.roles },
      authSecret(this.env),
      this.env.ACCESS_TOKEN_TTL_MINUTES,
    );
  }

  async create(
    user: SessionUser,
    options: { remember: boolean; userAgent?: string; ip?: string },
  ): Promise<IssuedTokens> {
    const secret = newRefreshSecret();
    const expiresAt = new Date(Date.now() + this.lifetimeMs(options.remember));
    const [session] = await this.db
      .insert(sessions)
      .values({
        userId: user.id,
        refreshHash: hashRefreshSecret(secret),
        remember: options.remember,
        userAgent: options.userAgent?.slice(0, 500),
        ip: options.ip?.slice(0, 45),
        expiresAt,
      })
      .returning({ id: sessions.id });
    return {
      access: await this.accessFor(user, session!.id),
      refresh: formatRefreshToken(session!.id, secret),
      refreshExpiresAt: expiresAt,
      remember: options.remember,
      user,
    };
  }

  /**
   * Échange le jeton de renouvellement contre un nouveau (rotation). Un jeton déjà remplacé
   * et présenté hors du délai de grâce est considéré comme volé : la session est révoquée.
   */
  async refresh(token: string | undefined): Promise<RefreshOutcome> {
    const parsed = parseRefreshToken(token);
    if (!parsed) return { ok: false, reason: "missing" };

    const [session] = await this.db.select().from(sessions).where(eq(sessions.id, parsed.sessionId));
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      return { ok: false, reason: "invalid" };
    }

    const presented = hashRefreshSecret(parsed.secret);
    const isCurrent = sameHash(presented, session.refreshHash);
    const isRecentPrevious =
      sameHash(presented, session.previousRefreshHash) &&
      session.rotatedAt !== null &&
      Date.now() - session.rotatedAt.getTime() < ROTATION_GRACE_MS;

    if (!isCurrent && !isRecentPrevious) {
      await this.revoke(session.id);
      this.logger.warn(`Jeton de renouvellement rejoué : session ${session.id} révoquée.`);
      return { ok: false, reason: "replayed" };
    }

    const user = await this.loadUser(session.userId);
    if (!user) {
      await this.revoke(session.id);
      return { ok: false, reason: "invalid" };
    }

    if (isRecentPrevious) {
      // Un autre onglet vient de faire la rotation : son cookie est déjà le bon, seul l'accès est renouvelé.
      return {
        ok: true,
        tokens: {
          access: await this.accessFor(user, session.id),
          refreshExpiresAt: session.expiresAt,
          remember: session.remember,
          user,
        },
      };
    }

    const secret = newRefreshSecret();
    const expiresAt = new Date(Date.now() + this.lifetimeMs(session.remember));
    // La condition sur l'ancienne empreinte empêche deux rotations concurrentes du même jeton.
    const rotated = await this.db
      .update(sessions)
      .set({
        previousRefreshHash: session.refreshHash,
        refreshHash: hashRefreshSecret(secret),
        rotatedAt: sql`now()`,
        expiresAt,
      })
      .where(and(eq(sessions.id, session.id), eq(sessions.refreshHash, session.refreshHash)))
      .returning({ id: sessions.id });
    if (rotated.length === 0) {
      // Rotation faite en parallèle : on se comporte comme pour le délai de grâce.
      return {
        ok: true,
        tokens: {
          access: await this.accessFor(user, session.id),
          refreshExpiresAt: session.expiresAt,
          remember: session.remember,
          user,
        },
      };
    }

    return {
      ok: true,
      tokens: {
        access: await this.accessFor(user, session.id),
        refresh: formatRefreshToken(session.id, secret),
        refreshExpiresAt: expiresAt,
        remember: session.remember,
        user,
      },
    };
  }

  async revoke(sessionId: string) {
    await this.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
  }

  /**
   * Le jeton d'accès reste valable jusqu'à 15 minutes après une déconnexion à distance :
   * les actions sensibles vérifient en plus que la session est toujours ouverte.
   */
  async isActive(sessionId: string, userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, sql`now()`),
        ),
      );
    return Boolean(row);
  }

  /** Appareils où le compte est connecté : sessions ni révoquées ni expirées, la plus récente d'abord. */
  async listForUser(userId: string, currentSessionId: string): Promise<DeviceSession[]> {
    const rows = await this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, sql`now()`)))
      .orderBy(desc(sql`coalesce(${sessions.rotatedAt}, ${sessions.createdAt})`));
    return rows.map((row) => ({
      id: row.id,
      current: row.id === currentSessionId,
      userAgent: row.userAgent,
      ip: row.ip,
      createdAt: row.createdAt.toISOString(),
      lastActiveAt: (row.rotatedAt ?? row.createdAt).toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      remember: row.remember,
    }));
  }

  /** Déconnecte un appareil du titulaire. Renvoie false si la session n'est pas la sienne ou déjà fermée. */
  async revokeOwn(userId: string, sessionId: string): Promise<boolean> {
    const revoked = await this.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return revoked.length > 0;
  }

  /** « Déconnecter les autres appareils » : garde uniquement la session en cours. */
  async revokeOthers(userId: string, currentSessionId: string): Promise<number> {
    const revoked = await this.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.userId, userId), ne(sessions.id, currentSessionId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return revoked.length;
  }

  /** Déconnecte tous les appareils d'un utilisateur (changement de mot de passe, compte compromis). */
  async revokeAllForUser(userId: string) {
    await this.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }

  /** Déconnexion : révoque la session du cookie, si le jeton correspond bien à elle. */
  async revokeByToken(token: string | undefined) {
    const parsed = parseRefreshToken(token);
    if (!parsed) return;
    const [session] = await this.db.select().from(sessions).where(eq(sessions.id, parsed.sessionId));
    if (!session) return;
    const presented = hashRefreshSecret(parsed.secret);
    if (sameHash(presented, session.refreshHash) || sameHash(presented, session.previousRefreshHash)) {
      await this.revoke(session.id);
    }
  }
}

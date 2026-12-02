import { createHmac, timingSafeEqual } from "node:crypto";
import { Inject, Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { and, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";
import { authSecret, ENV, type Env } from "../config/env";
import { DATABASE, type Database } from "../database/database.module";
import { listings, profiles, users } from "../database/schema";
import { MailService } from "../mail/mail.service";
import { SettingsService } from "../settings/settings.service";
import { SellerListingsService } from "./seller-listings.service";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** Le lien « Toujours disponible » reste utilisable 30 jours après l'expiration. */
const LINK_GRACE_MS = 30 * DAY_MS;

export interface LifecycleReport {
  expired: number;
  reminded: number;
}

/**
 * Tâches de fond du cycle de vie (RG-ANN-03) : expiration après 60 jours sans confirmation,
 * rappels par e-mail à J-7 et J-3 avec un lien « Toujours disponible » en un clic.
 */
@Injectable()
export class LifecycleService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(LifecycleService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DATABASE) private readonly db: Database,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
    private readonly sellerListings: SellerListingsService,
  ) {}

  onModuleInit() {
    // Les tests déclenchent la tâche eux-mêmes.
    if (this.env.NODE_ENV === "test") return;
    const run = () =>
      void this.runOnce().catch((error: unknown) => this.logger.error(`Tâche du cycle de vie en échec : ${(error as Error).message}`));
    setTimeout(run, 30_000).unref();
    this.timer = setInterval(run, HOUR_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async runOnce(now = new Date()): Promise<LifecycleReport> {
    const expired = await this.db
      .update(listings)
      .set({ status: "expired", statusChangedAt: now })
      .where(and(inArray(listings.status, ["published", "under_offer"]), lte(listings.expiresAt, now), isNull(listings.deletedAt)))
      .returning({ id: listings.id });

    const reminderDays = [...(await this.settings.get("listing.expiryReminderDays"))].sort((a, b) => a - b);
    const horizon = Math.max(...reminderDays, 0);
    const candidates = await this.db
      .select({
        id: listings.id,
        title: listings.title,
        expiresAt: listings.expiresAt,
        lastReminder: listings.lastExpiryReminderDays,
        email: users.email,
        locale: users.locale,
        displayName: profiles.displayName,
      })
      .from(listings)
      .innerJoin(users, eq(users.id, listings.sellerId))
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(
        and(
          inArray(listings.status, ["published", "under_offer"]),
          isNull(listings.deletedAt),
          gt(listings.expiresAt, now),
          lte(listings.expiresAt, new Date(now.getTime() + horizon * DAY_MS)),
        ),
      );

    let reminded = 0;
    for (const listing of candidates) {
      const remaining = listing.expiresAt!.getTime() - now.getTime();
      // Le rappel le plus proche qui s'applique : jamais deux rappels d'un coup.
      const days = reminderDays.find((d) => remaining <= d * DAY_MS);
      if (days === undefined || (listing.lastReminder !== null && listing.lastReminder <= days)) continue;
      const displayName = listing.displayName ?? listing.email.split("@")[0]!;
      try {
        await this.mail.sendListingReminder({
          to: { email: listing.email, name: displayName },
          displayName,
          locale: listing.locale,
          title: listing.title,
          days,
          confirmUrl: this.confirmUrl(listing.id, listing.expiresAt!),
        });
        await this.db.update(listings).set({ lastExpiryReminderDays: days }).where(eq(listings.id, listing.id));
        reminded++;
      } catch (error) {
        this.logger.error(`Rappel d'expiration non envoyé (${listing.id}) : ${(error as Error).message}`);
      }
    }
    if (expired.length || reminded) this.logger.log(`Cycle de vie : ${expired.length} expirée(s), ${reminded} rappel(s).`);
    return { expired: expired.length, reminded };
  }

  private signature(listingId: string, expiresAt: number) {
    return createHmac("sha256", authSecret(this.env)).update(`confirm:${listingId}:${expiresAt}`).digest("base64url");
  }

  /**
   * Jeton du lien « Toujours disponible » : lié à la date d'expiration en cours, il devient
   * caduc dès que l'annonce est reconfirmée (nouvelle date).
   */
  confirmToken(listingId: string, expiresAt: Date): string {
    const exp = expiresAt.getTime();
    return `${listingId}.${exp}.${this.signature(listingId, exp)}`;
  }

  confirmUrl(listingId: string, expiresAt: Date): string {
    const token = this.confirmToken(listingId, expiresAt);
    return `${this.env.API_PUBLIC_URL.replace(/\/$/, "")}/listings/confirm-availability?token=${encodeURIComponent(token)}`;
  }

  /** Vérifie le jeton et reconfirme l'annonce ; renvoie l'annonce ou null si le lien n'est plus valable. */
  async confirmWithToken(token: string) {
    const [listingId, exp, sig] = token.split(".");
    const expiresAt = Number(exp);
    if (!listingId || !sig || !Number.isFinite(expiresAt)) return null;
    const expected = Buffer.from(this.signature(listingId, expiresAt));
    if (expected.length !== Buffer.from(sig).length || !timingSafeEqual(expected, Buffer.from(sig))) return null;
    if (Date.now() > expiresAt + LINK_GRACE_MS) return null;
    const [listing] = await this.db
      .select({ expiresAt: listings.expiresAt })
      .from(listings)
      .where(and(eq(listings.id, listingId), sql`${listings.expiresAt} = ${new Date(expiresAt)}`));
    if (!listing) return null;
    try {
      return await this.sellerListings.confirmFromReminder(listingId);
    } catch {
      return null;
    }
  }
}

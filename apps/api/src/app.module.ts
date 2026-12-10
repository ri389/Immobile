import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { ConfigModule } from "./config/config.module";
import { ENV, type Env } from "./config/env";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health/health.controller";
import { ListingsModule } from "./listings/listings.module";
import { MailModule } from "./mail/mail.module";
import { SettingsModule } from "./settings/settings.module";
import { StorageModule } from "./storage/storage.module";
import { ContactModule } from "./contact/contact.module";
import { FavoritesModule } from "./favorites/favorites.module";
import { VisitsModule } from "./visits/visits.module";
import { ZonesModule } from "./zones/zones.module";

@Module({
  imports: [
    ConfigModule,
    ThrottlerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        throttlers: [{ ttl: env.THROTTLE_TTL_MS, limit: env.THROTTLE_LIMIT }],
        // Les tests automatisés enchaînent des dizaines de requêtes depuis la même adresse.
        // Les appels du serveur du site (rendu des pages) viennent de la machine elle-même : sans
        // exception, tous les visiteurs partageraient le même quota. Une adresse locale ne peut pas
        // être usurpée via X-Forwarded-For : seuls les proxys de confiance sont lus.
        skipIf: (context) => {
          if (env.NODE_ENV === "test") return true;
          const ip = context.switchToHttp().getRequest<{ ip?: string }>().ip ?? "";
          return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
        },
      }),
    }),
    DatabaseModule,
    MailModule,
    SettingsModule,
    StorageModule,
    AuthModule,
    ListingsModule,
    ZonesModule,
    VisitsModule,
    FavoritesModule,
    ContactModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

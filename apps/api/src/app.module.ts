import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { ConfigModule } from "./config/config.module";
import { ENV, type Env } from "./config/env";
import { DatabaseModule } from "./database/database.module";
import { EmailTokensModule } from "./email-tokens/email-tokens.module";
import { HealthController } from "./health/health.controller";
import { MailModule } from "./mail/mail.module";
import { ZonesModule } from "./zones/zones.module";

@Module({
  imports: [
    ConfigModule,
    ThrottlerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => [{ ttl: env.THROTTLE_TTL_MS, limit: env.THROTTLE_LIMIT }],
    }),
    DatabaseModule,
    MailModule,
    EmailTokensModule,
    ZonesModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

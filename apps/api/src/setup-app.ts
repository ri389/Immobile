import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { resolve } from "node:path";
import express from "express";
import helmet from "helmet";
import type { Env } from "./config/env";

/** Configuration commune à l'exécution réelle et aux tests de bout en bout. */
export function setupApp(app: INestApplication, env: Env) {
  app.setGlobalPrefix("api/v1");
  // Derrière un proxy, l'adresse du visiteur vient de X-Forwarded-For (limites de débit, vues uniques).
  if (env.TRUST_PROXY > 0) app.getHttpAdapter().getInstance().set("trust proxy", env.TRUST_PROXY);
  app.use(
    helmet({
      contentSecurityPolicy: {
        // En local (http), ne pas forcer le passage en https des ressources.
        directives: { upgradeInsecureRequests: env.NODE_ENV === "production" ? [] : null },
      },
    }),
  );
  app.enableCors({ origin: env.WEB_ORIGIN, credentials: true });

  // Photos publiques des annonces. En production, elles sont servies par le stockage objet (CDN).
  app.use(
    "/media",
    express.static(resolve(env.STORAGE_DIR, "public"), {
      immutable: true,
      maxAge: "365d",
      index: false,
      fallthrough: false,
      setHeaders: (response) => {
        // Le site (autre origine) affiche ces images : helmet les réserverait sinon à l'API.
        response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      },
    }),
  );
  app.enableShutdownHooks();

  if (env.SWAGGER_ENABLED) {
    const config = new DocumentBuilder()
      .setTitle("Immobile API")
      .setDescription("API de la plateforme immobilière Immobile")
      .setVersion("0.1.0")
      .build();
    SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, config));
  }
}

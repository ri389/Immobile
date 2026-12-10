import "reflect-metadata";
import type { Server } from "node:http";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { loadEnv } from "./config/env";
import { setupApp } from "./setup-app";

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule);
  setupApp(app, env);
  // Derrière un relais (site Next, Cloudflare, nginx), les connexions sont réutilisées : l'API doit
  // les garder ouvertes plus longtemps que le relais, sinon elle en ferme une au moment où il
  // s'en sert (ECONNRESET, erreur 500 aléatoire). 5 s par défaut dans Node.
  const server = app.getHttpServer() as Server;
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  await app.listen(env.PORT);
}

void bootstrap();

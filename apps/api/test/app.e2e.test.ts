import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { loadEnv } from "../src/config/env";
import { setupApp } from "../src/setup-app";

/**
 * Tests de bout en bout de l'API. Ils exigent une base migrée et amorcée
 * (pnpm db:up && pnpm db:migrate && pnpm db:seed).
 */
describe("API (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app, loadEnv());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it("GET /api/v1/health répond avec la base active", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/health").expect(200);
    expect(response.body).toEqual({ status: "ok", service: "immobile-api", database: "up" });
  });

  it("ajoute les en-têtes de sécurité (helmet)", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/health");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("GET /api/v1/zones trouve un quartier sans accent", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/zones?q=fidjrosse").expect(200);
    expect(response.body[0]).toMatchObject({ slug: "fidjrosse", nameFr: "Fidjrossè", level: "neighborhood" });
  });

  it("GET /api/v1/zones valide les paramètres avec Zod", async () => {
    const response = await request(app.getHttpServer()).get("/api/v1/zones?limit=500").expect(400);
    expect(response.body.issues[0].path).toBe("limit");
  });

  it("sert la documentation OpenAPI", async () => {
    await request(app.getHttpServer()).get("/api/docs-json").expect(200);
  });
});

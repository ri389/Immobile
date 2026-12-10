import { describe, expect, it, vi } from "vitest";
import { parseEnv } from "../config/env";
import { MailService } from "./mail.service";
import type { MailTransport } from "./mail.types";

const env = parseEnv({ DATABASE_URL: "postgres://x", WEB_ORIGIN: "https://immobile.bj" });

function setup() {
  const send = vi.fn<MailTransport["send"]>(async () => ({ messageId: "<id>" }));
  return { send, service: new MailService(env, { send }) };
}

describe("MailService.sendVerifyEmail", () => {
  it("envoie un lien de confirmation dans la langue du destinataire", async () => {
    const { send, service } = setup();
    await service.sendVerifyEmail({
      to: { email: "afi@exemple.bj", name: "Afi" },
      displayName: "Afi",
      locale: "fr",
      token: "abc_123",
    });

    const [message, from] = send.mock.calls[0]!;
    expect(from).toEqual({ email: "no-reply@immobile.bj", name: "Immobile" });
    expect(message.subject).toBe("Confirmez votre adresse e-mail");
    expect(message.tags).toEqual(["signup"]);
    const link = "https://immobile.bj/fr/inscription/verification?token=abc_123";
    expect(message.text).toContain(link);
    expect(message.html).toContain(link);
    expect(message.text).toContain("valable 24 heures");
  });

  it("rédige l'e-mail en anglais pour un compte anglophone", async () => {
    const { send, service } = setup();
    await service.sendVerifyEmail({ to: { email: "a@b.co" }, displayName: "Sam", locale: "en", token: "t" });

    const [message] = send.mock.calls[0]!;
    expect(message.subject).toBe("Confirm your email address");
    expect(message.html).toContain('lang="en"');
    expect(message.text).toContain("https://immobile.bj/en/inscription/verification?token=t");
  });

  it("ne reprend pas le nom saisi (l'e-mail part vers une adresse non encore vérifiée)", async () => {
    const { send, service } = setup();
    const name = 'Gagnez 1 000 000 FCFA sur http://arnaque.example <img src=x onerror="alert(1)">';
    await service.sendVerifyEmail({ to: { email: "a@b.co" }, displayName: name, locale: "fr", token: "t" });

    const [message] = send.mock.calls[0]!;
    expect(message.html).not.toContain("arnaque");
    expect(message.text).not.toContain("arnaque");
  });
});

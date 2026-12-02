import { describe, expect, it, vi } from "vitest";
import { BREVO_SEND_URL, BrevoTransport } from "./brevo.transport";
import { MailDeliveryError } from "./mail.types";

const message = {
  to: { email: "afi@exemple.bj", name: "Afi" },
  subject: "Objet",
  html: "<p>Bonjour</p>",
  text: "Bonjour",
  tags: ["signup"],
};
const from = { email: "no-reply@immobile.bj", name: "ImmoBile" };

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

describe("BrevoTransport", () => {
  it("appelle l'API transactionnelle avec la clé et le contenu attendus", async () => {
    const fetchFn = fakeFetch(201, { messageId: "<abc@relay>" });
    const sent = await new BrevoTransport("xkeysib-test", fetchFn).send(message, from);

    expect(sent).toEqual({ messageId: "<abc@relay>" });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(BREVO_SEND_URL);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "api-key": "xkeysib-test" });
    expect(JSON.parse(init.body as string)).toEqual({
      sender: from,
      to: [message.to],
      subject: "Objet",
      htmlContent: "<p>Bonjour</p>",
      textContent: "Bonjour",
      tags: ["signup"],
    });
  });

  it("transforme un refus de Brevo en MailDeliveryError", async () => {
    const fetchFn = fakeFetch(400, { code: "invalid_parameter", message: "sender is invalid" });
    const error = await new BrevoTransport("k", fetchFn).send(message, from).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MailDeliveryError);
    expect(error).toMatchObject({ status: 400, code: "invalid_parameter" });
    expect((error as Error).message).toContain("sender is invalid");
  });

  it("signale une panne réseau", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(new BrevoTransport("k", fetchFn).send(message, from)).rejects.toThrow(/injoignable/);
  });
});

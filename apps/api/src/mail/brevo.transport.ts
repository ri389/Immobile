import {
  MailDeliveryError,
  type MailAddress,
  type MailMessage,
  type MailTransport,
  type SentMail,
} from "./mail.types";

export const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";
const TIMEOUT_MS = 10_000;

/** Envoi via l'API transactionnelle de Brevo (POST /v3/smtp/email). */
export class BrevoTransport implements MailTransport {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(message: MailMessage, from: MailAddress): Promise<SentMail> {
    let response: Response;
    try {
      response = await this.fetchFn(BREVO_SEND_URL, {
        method: "POST",
        headers: {
          "api-key": this.apiKey,
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sender: from,
          to: [message.to],
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
          ...(message.replyTo ? { replyTo: message.replyTo } : {}),
          ...(message.tags?.length ? { tags: message.tags } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new MailDeliveryError(`Brevo injoignable : ${(error as Error).message}`);
    }

    const body = (await response.json().catch(() => ({}))) as {
      messageId?: string;
      code?: string;
      message?: string;
    };
    if (!response.ok) {
      throw new MailDeliveryError(
        `Brevo a refusé l'envoi (${response.status}) : ${body.message ?? "réponse illisible"}`,
        response.status,
        body.code,
      );
    }
    if (!body.messageId) {
      throw new MailDeliveryError("Brevo n'a pas renvoyé d'identifiant de message.", response.status);
    }
    return { messageId: body.messageId };
  }
}

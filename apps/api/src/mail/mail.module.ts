import { Global, Module } from "@nestjs/common";
import { ENV, type Env } from "../config/env";
import { BrevoTransport } from "./brevo.transport";
import { ConsoleTransport } from "./console.transport";
import { MailService } from "./mail.service";
import { MAIL_TRANSPORT, type MailTransport } from "./mail.types";

export function createMailTransport(env: Env): MailTransport {
  if (env.MAIL_TRANSPORT === "brevo") {
    // La validation de l'environnement garantit la présence de la clé dans ce cas.
    return new BrevoTransport(env.BREVO_API_KEY!);
  }
  return new ConsoleTransport();
}

@Global()
@Module({
  providers: [{ provide: MAIL_TRANSPORT, inject: [ENV], useFactory: createMailTransport }, MailService],
  exports: [MailService],
})
export class MailModule {}

import { Module } from "@nestjs/common";
import { EmailTokensService } from "./email-tokens.service";
import { EmailVerificationService } from "./email-verification.service";

/** Jetons envoyés par e-mail. Le module d'authentification l'importera pour l'inscription. */
@Module({
  providers: [EmailTokensService, EmailVerificationService],
  exports: [EmailTokensService, EmailVerificationService],
})
export class EmailTokensModule {}

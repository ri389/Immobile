import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Logger, Post } from "@nestjs/common";
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  registerSchema,
  resendVerificationSchema,
  verifyEmailSchema,
  type RegisterInput,
  type ResendVerificationInput,
  type VerifyEmailInput,
} from "@immobile/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { EmailVerificationService } from "../email-tokens/email-verification.service";
import { AuthService } from "./auth.service";

const HOUR_MS = 3_600_000;

/** Réponse identique que l'adresse soit libre, déjà prise ou inconnue (pas d'énumération). */
const CHECK_INBOX = {
  status: "check_inbox",
  message: "Si cette adresse peut recevoir un lien de confirmation, il vient d'être envoyé.",
} as const;

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly verification: EmailVerificationService,
  ) {}

  @Post("register")
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 10, ttl: HOUR_MS } })
  @ApiOperation({ summary: "Créer un compte (en attente jusqu'à la confirmation de l'e-mail)" })
  @ApiBody({
    schema: {
      example: {
        email: "afi@exemple.bj",
        password: "un mot de passe long",
        displayName: "Afi K.",
        locale: "fr",
        acceptTerms: true,
      },
    },
  })
  @ApiResponse({ status: 202, description: "Message neutre, que l'adresse soit libre ou non." })
  @ApiResponse({ status: 400, description: "Données invalides ou mot de passe trop courant." })
  async register(@Body(new ZodValidationPipe(registerSchema)) body: RegisterInput) {
    await this.auth.register(body);
    return CHECK_INBOX;
  }

  @Post("verify-email")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: HOUR_MS } })
  @ApiOperation({ summary: "Confirmer l'adresse e-mail avec le jeton reçu par e-mail" })
  @ApiBody({ schema: { example: { token: "jeton-reçu-dans-le-lien" } } })
  @ApiResponse({ status: 200, description: "Adresse confirmée, compte actif." })
  @ApiResponse({ status: 400, description: "Lien invalide, expiré ou déjà utilisé." })
  async verifyEmail(@Body(new ZodValidationPipe(verifyEmailSchema)) body: VerifyEmailInput) {
    if (!(await this.verification.confirm(body.token))) {
      throw new BadRequestException({
        statusCode: 400,
        error: "Bad Request",
        code: "invalid_or_expired_token",
        message: "Ce lien n'est plus valable. Demandez-en un nouveau.",
      });
    }
    return { status: "verified" } as const;
  }

  @Post("resend-verification")
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 10, ttl: HOUR_MS } })
  @ApiOperation({ summary: "Renvoyer le lien de confirmation (3 par heure et par compte)" })
  @ApiBody({ schema: { example: { email: "afi@exemple.bj" } } })
  @ApiResponse({ status: 202, description: "Message neutre, que le compte existe ou non." })
  async resendVerification(
    @Body(new ZodValidationPipe(resendVerificationSchema)) body: ResendVerificationInput,
  ) {
    try {
      await this.verification.resendByEmail(body.email);
    } catch (error) {
      this.logger.error(`Échec du renvoi du lien de confirmation : ${(error as Error).message}`);
    }
    return CHECK_INBOX;
  }
}

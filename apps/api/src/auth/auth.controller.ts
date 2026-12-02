import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiBody, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  resetTokenSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
  type ResetTokenInput,
  resendVerificationSchema,
  verifyEmailSchema,
  type RegisterInput,
  type ResendVerificationInput,
  type VerifyEmailInput,
} from "@immobile/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ENV, type Env } from "../config/env";
import { EmailVerificationService } from "../email-tokens/email-verification.service";
import { AccessGuard, CurrentAuth } from "./access.guard";
import { AuthService } from "./auth.service";
import { clearAuthCookies, REFRESH_COOKIE, readCookie, setAuthCookies } from "./cookies";
import { PasswordResetService } from "./password-reset.service";
import { SessionsService } from "./sessions.service";
import type { AccessClaims } from "./tokens";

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
    @Inject(ENV) private readonly env: Env,
    private readonly auth: AuthService,
    private readonly verification: EmailVerificationService,
    private readonly sessions: SessionsService,
    private readonly passwordReset: PasswordResetService,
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

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 15 * 60_000 } })
  @ApiOperation({ summary: "Se connecter : pose les cookies de session (HttpOnly)" })
  @ApiBody({ schema: { example: { email: "afi@exemple.bj", password: "un mot de passe long", remember: true } } })
  @ApiResponse({ status: 200, description: "Connecté : renvoie l'utilisateur." })
  @ApiResponse({ status: 401, description: "invalid_credentials : e-mail ou mot de passe incorrect." })
  @ApiResponse({ status: 403, description: "email_not_verified (lien renvoyé) ou account_suspended." })
  @ApiResponse({ status: 423, description: "account_locked : trop d'échecs, réessayer après retryAfterSeconds." })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const outcome = await this.auth.login(body, {
      userAgent: request.headers["user-agent"],
      ip: request.ip,
    });
    switch (outcome.kind) {
      case "ok":
        setAuthCookies(response, this.env, {
          access: outcome.tokens.access,
          refresh: outcome.tokens.refresh,
          refreshExpiresAt: outcome.tokens.refreshExpiresAt,
          remember: outcome.tokens.remember,
        });
        return { user: outcome.tokens.user };
      case "invalid_credentials":
        throw new UnauthorizedException({
          statusCode: 401,
          error: "Unauthorized",
          code: "invalid_credentials",
          message: "E-mail ou mot de passe incorrect.",
        });
      case "locked":
        response.setHeader("Retry-After", String(outcome.retryAfterSeconds));
        throw new HttpException(
          {
            statusCode: 423,
            error: "Locked",
            code: "account_locked",
            message: "Trop de tentatives : la connexion est temporairement bloquée.",
            retryAfterSeconds: outcome.retryAfterSeconds,
          },
          HttpStatus.LOCKED,
        );
      case "email_not_verified":
        throw new ForbiddenException({
          statusCode: 403,
          error: "Forbidden",
          code: "email_not_verified",
          message: "Adresse e-mail non confirmée : un nouveau lien vient d'être envoyé.",
        });
      case "suspended":
        throw new ForbiddenException({
          statusCode: 403,
          error: "Forbidden",
          code: "account_suspended",
          message: "Ce compte est suspendu. Vous pouvez contester cette décision auprès de l'équipe.",
        });
    }
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 120, ttl: 15 * 60_000 } })
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: "Renouveler la session (rotation du jeton de renouvellement)" })
  @ApiResponse({ status: 200, description: "Nouveaux cookies posés : renvoie l'utilisateur." })
  @ApiResponse({ status: 401, description: "Session absente, expirée, révoquée ou jeton rejoué." })
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const outcome = await this.sessions.refresh(readCookie(request, REFRESH_COOKIE));
    if (!outcome.ok) {
      clearAuthCookies(response, this.env);
      throw new UnauthorizedException({
        statusCode: 401,
        error: "Unauthorized",
        code: outcome.reason === "replayed" ? "session_revoked" : "session_expired",
        message: "Session expirée : reconnectez-vous.",
      });
    }
    setAuthCookies(response, this.env, outcome.tokens);
    return { user: outcome.tokens.user };
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Se déconnecter : révoque la session de cet appareil" })
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.sessions.revokeByToken(readCookie(request, REFRESH_COOKIE));
    clearAuthCookies(response, this.env);
  }

  @Get("me")
  @UseGuards(AccessGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: "Utilisateur connecté" })
  @ApiResponse({ status: 401, description: "Jeton d'accès absent ou expiré : appeler /auth/refresh." })
  async me(@CurrentAuth() auth: AccessClaims) {
    const user = await this.sessions.loadUser(auth.sub);
    if (!user) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: "Unauthorized",
        code: "unauthenticated",
        message: "Connexion requise.",
      });
    }
    return { user };
  }

  @Post("forgot-password")
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 10, ttl: HOUR_MS } })
  @ApiOperation({ summary: "Recevoir un lien de réinitialisation (3 par heure et par compte)" })
  @ApiBody({ schema: { example: { email: "afi@exemple.bj" } } })
  @ApiResponse({ status: 202, description: "Message neutre, que le compte existe ou non." })
  async forgotPassword(@Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput) {
    try {
      await this.passwordReset.requestReset(body.email);
    } catch (error) {
      this.logger.error(`Échec de l'envoi du lien de réinitialisation : ${(error as Error).message}`);
    }
    return {
      status: "check_inbox",
      message: "Si un compte correspond à cette adresse, un lien de réinitialisation vient d'être envoyé.",
    } as const;
  }

  @Post("reset-password/check")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: HOUR_MS } })
  @ApiOperation({ summary: "Vérifier qu'un lien de réinitialisation est encore utilisable (sans le consommer)" })
  @ApiBody({ schema: { example: { token: "jeton-reçu-dans-le-lien" } } })
  async checkResetToken(@Body(new ZodValidationPipe(resetTokenSchema)) body: ResetTokenInput) {
    return { valid: await this.passwordReset.isTokenValid(body.token) };
  }

  @Post("reset-password")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: HOUR_MS } })
  @ApiOperation({ summary: "Choisir un nouveau mot de passe (déconnecte tous les appareils)" })
  @ApiBody({ schema: { example: { token: "jeton-reçu-dans-le-lien", password: "un nouveau mot de passe" } } })
  @ApiResponse({ status: 200, description: "Mot de passe changé." })
  @ApiResponse({ status: 400, description: "invalid_or_expired_token ou password_too_common." })
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!(await this.passwordReset.resetPassword(body.token, body.password))) {
      throw new BadRequestException({
        statusCode: 400,
        error: "Bad Request",
        code: "invalid_or_expired_token",
        message: "Ce lien n'est plus valable. Demandez-en un nouveau.",
      });
    }
    // Les sessions ont été révoquées : on efface aussi les cookies de ce navigateur.
    clearAuthCookies(response, this.env);
    return { status: "password_reset" } as const;
  }
}

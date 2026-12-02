import { Module } from "@nestjs/common";
import { EmailTokensModule } from "../email-tokens/email-tokens.module";
import { AuthController } from "./auth.controller";
import { AccessGuard } from "./access.guard";
import { AuthService } from "./auth.service";
import { PasswordResetService } from "./password-reset.service";
import { SessionsController } from "./sessions.controller";
import { SessionsService } from "./sessions.service";

@Module({
  imports: [EmailTokensModule],
  controllers: [AuthController, SessionsController],
  providers: [AuthService, SessionsService, PasswordResetService, AccessGuard],
  exports: [SessionsService, AccessGuard],
})
export class AuthModule {}

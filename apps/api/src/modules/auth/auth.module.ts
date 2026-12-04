import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { NoopRecoveryMailer, RECOVERY_MAILER_TOKEN } from "./recovery-mailer.port";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: RECOVERY_MAILER_TOKEN,
      useClass: NoopRecoveryMailer,
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}

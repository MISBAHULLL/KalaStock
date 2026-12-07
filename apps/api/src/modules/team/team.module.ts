import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AuditLogsService } from "./audit-logs.service";
import { AuditLogsController, TeamController } from "./team.controller";
import { TeamService } from "./team.service";

@Module({
  imports: [AuthModule],
  controllers: [TeamController, AuditLogsController],
  providers: [TeamService, AuditLogsService],
  exports: [TeamService, AuditLogsService],
})
export class TeamModule {}

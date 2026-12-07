import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CostSimulatorController, ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";

@Module({
  imports: [AuthModule],
  controllers: [ReportsController, CostSimulatorController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}

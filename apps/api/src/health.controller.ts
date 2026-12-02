import { Controller, Get } from "@nestjs/common";
import { KalaDecimal } from "@kalastock/domain";

@Controller("health")
export class HealthController {
  @Get()
  getHealth() {
    const precisionCheck = new KalaDecimal("0.1").plus("0.2").toString();
    return {
      status: "ok",
      service: "kalastock-api",
      decimalCheck: precisionCheck,
      timestamp: new Date().toISOString(),
    };
  }
}

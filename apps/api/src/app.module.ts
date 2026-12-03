import { MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { GlobalHttpExceptionFilter } from "./common/filters/global-http-exception.filter";
import { RequestIdMiddleware } from "./common/http/request-id.middleware";
import { HealthController } from "./health.controller";

@Module({
  controllers: [HealthController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: GlobalHttpExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes("*");
  }
}

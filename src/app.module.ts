import {
    Module,
    ValidationPipe,
    type NestModule,
    type MiddlewareConsumer,
} from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { appConfig } from "./config/app.config.js";
import { HttpExceptionFilter } from "./filters/http-exception.filter.js";
import { MetricsService } from "./services/metrics.service.js";
import { MetricsController } from "./controllers/metrics/metrics.controller.js";
import { HealthController } from "./controllers/health/health.controller.js";
import { OptimizeController } from "./controllers/optimize-controller/optimize.controller.js";
import { OptimizeService } from "./services/optimize.service.js";
import { AllowService } from "./services/allow.service.js";
import { RequestLoggerMiddleware } from "./middleware/RequestLoggerMiddleware.js";
import { ImgLoaderService } from "./services/img-loader.service.js";

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            cache: true,
            load: [appConfig],
        }),
    ],
    controllers: [OptimizeController, MetricsController, HealthController],
    providers: [
        OptimizeService,
        AllowService,
        ImgLoaderService,
        MetricsService,
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
        {
            provide: APP_PIPE,
            useValue: new ValidationPipe({
                transform: true,
                whitelist: true,
                stopAtFirstError: true,
            }),
        },
    ],
})
export class AppModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
        consumer.apply(RequestLoggerMiddleware).forRoutes("{*splat}");
    }
}

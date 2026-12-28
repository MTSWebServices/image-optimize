import {
    Module,
    type NestModule,
    type MiddlewareConsumer,
} from "@nestjs/common";
import { MetricsController } from "./controllers/metrics/metrics.controller.js";
import { OptimizeController } from "./controllers/optimize-controller/optimize.controller.js";
import { OptimizeService } from "./services/optimize.service.js";
import { AllowService } from "./services/allow.service.js";
import { RequestLoggerMiddleware } from "./middleware/RequestLoggerMiddleware.js";
import { ImgLoaderService } from "./services/img-loader.service.js";

@Module({
    imports: [],
    controllers: [OptimizeController, MetricsController],
    providers: [OptimizeService, AllowService, ImgLoaderService],
})
export class AppModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
        consumer.apply(RequestLoggerMiddleware).forRoutes("{*splat}");
    }
}

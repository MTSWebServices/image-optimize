import { NestFactory } from "@nestjs/core";
import sharp from "sharp";
import { AppModule } from "./app.module.js";
import { JsonLogger } from "./services/json-logger.service.js";

// init variables
process.env.PORT ||= "3000";
process.env.ALLOW_SIZES ||= "100-1920";
process.env.ALLOW_SOURCES ||= "*";
process.env.SHARP_CONCURRENCY ||= "0"; // https://sharp.pixelplumbing.com/api-utility#concurrency

sharp.concurrency(Number.parseInt(process.env.SHARP_CONCURRENCY, 10));

// init app
async function bootstrap() {
    const app = await NestFactory.create(AppModule, {
        logger: new JsonLogger(),
    });

    await app.listen(process.env.PORT as string, "0.0.0.0");
}
await bootstrap();

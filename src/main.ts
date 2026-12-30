import { ConsoleLogger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { appConfig, type AppConfig } from "./config/app.config.js";

async function bootstrap() {
    const app = await NestFactory.create(AppModule, {
        logger: new ConsoleLogger({ json: true }),
    });
    app.enableShutdownHooks();
    const { port } = app.get<AppConfig>(appConfig.KEY);
    await app.listen(port, "0.0.0.0");
}
await bootstrap();

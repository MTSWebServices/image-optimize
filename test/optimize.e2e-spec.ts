import { Test, TestingModule } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import type { App } from "supertest/types.js";
import { AppModule } from "../src/app.module.js";
import Fastify from "fastify";
import sharp from "sharp";
import { readFileSync } from "node:fs";

describe("OptimizeController (e2e)", () => {
    let app: INestApplication<App>;
    const fastify = Fastify();
    let src: string;

    beforeAll(async () => {
        const imageBuffer = readFileSync(
            new URL("./test-files/znaem.png", import.meta.url),
        );

        fastify.get("/image", (_req, reply) =>
            reply
                .code(200)
                .header("Content-Type", "image/png")
                .send(imageBuffer),
        );

        const address = await fastify.listen({ host: "127.0.0.1", port: 0 });
        src = `${address}/image`;
    });

    afterAll(async () => {
        await fastify.close();
    });

    beforeEach(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication();
        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    it.each(["jpeg", "png", "webp", "avif"])(
        "should return resized and optimized %s",
        async (format) => {
            const response = await request(app.getHttpServer())
                .get("/optimize")
                .query({ src, size: 512, format })
                .expect("Content-Type", `image/${format}`)
                .expect(200);

            const image: Buffer = response.body;
            expect(response.headers["content-length"]).toBe(
                String(image.length),
            );
            const metadata = await sharp(image).metadata();
            expect(metadata.width).toBe(512);
            if (format === "avif") {
                expect(metadata).toMatchObject({
                    format: "heif",
                    compression: "av1",
                });
            } else {
                expect(metadata.format).toBe(format);
            }
        },
    );
});

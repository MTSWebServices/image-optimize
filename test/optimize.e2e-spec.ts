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

        fastify.get("/unsupported", () => "not an image");
        fastify.get("/empty", (_req, reply) => reply.send(Buffer.alloc(0)));
        fastify.get("/failure", (_req, reply) => reply.code(500).send());
        fastify.get("/timeout", (_req, reply) => reply.code(504).send());
        const address = await fastify.listen({ host: "127.0.0.1", port: 0 });
        src = `${address}/image`;

        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication({ logger: false });
        await app.init();
    });

    afterAll(async () => {
        await Promise.all([app?.close(), fastify.close()]);
    });

    it.each(["live", "ready"])("exposes /health/%s", async (check) => {
        await request(app.getHttpServer())
            .get(`/health/${check}`)
            .expect(200, { status: "ok" });
    });

    it.each([
        ["missing", 404, "NOT_FOUND"],
        ["unsupported", 415, "UNSUPPORTED_IMAGE_TYPE"],
        ["empty", 422, "INVALID_IMAGE"],
        ["failure", 502, "IMAGE_FETCH_FAILED"],
        ["timeout", 504, "IMAGE_FETCH_TIMEOUT"],
    ] as const)("reports %s sources as HTTP %i", async (path, status, code) => {
        const response = await request(app.getHttpServer())
            .get("/optimize")
            .query({ src: new URL(path, src).href, size: 512, format: "webp" })
            .expect(status);
        expect(response.headers["x-trace-id"]).toBeTruthy();
        expect(response.body).toEqual({
            statusCode: status,
            code,
            message: expect.any(String),
            traceId: response.headers["x-trace-id"],
        });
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

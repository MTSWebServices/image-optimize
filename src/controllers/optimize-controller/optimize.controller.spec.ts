import { Logger, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types.js";
import { AppModule } from "../../app.module.js";
import { AllowService } from "../../services/allow.service.js";
import { ImgLoaderService } from "../../services/img-loader.service.js";
import { OptimizeService } from "../../services/optimize.service.js";

describe("OptimizeController", () => {
    let app: INestApplication<App>;
    const getImage = vi.fn();
    const optimize = vi.fn();
    const src = "https://example.com/image.jpg";

    beforeAll(async () => {
        const fixture = await Test.createTestingModule({ imports: [AppModule] })
            .overrideProvider(AllowService)
            .useValue({
                isAllowedSources: (url: string) =>
                    url === src || url.startsWith(`${src}?key=`),
                isAllowedSizes: (size: number) => size <= 1920,
            })
            .overrideProvider(ImgLoaderService)
            .useValue({ getImage })
            .overrideProvider(OptimizeService)
            .useValue({ getOptimizedImage: optimize })
            .compile();
        app = fixture.createNestApplication();
        await app.init();
    });

    beforeEach(() => {
        getImage.mockReset();
        optimize.mockReset();
    });

    afterAll(async () => {
        await app.close();
    });

    it.each([
        [{ src: undefined }, 400, "'src' is required"],
        [{ src: "not a URL" }, 400, "HTTP(S) URL"],
        [{ src: "ftp://example.com/photo" }, 400, "HTTP(S) URL"],
        [{ src: `${src}%ZZ` }, 400, "Invalid 'src' encoding"],
        [{ size: undefined }, 400, "'size' is required"],
        [{ size: "" }, 400, "positive integer"],
        [{ size: "512px" }, 400, "positive integer"],
        [{ size: "500.5" }, 400, "positive integer"],
        [{ size: "abc" }, 400, "positive integer"],
        [{ size: "0" }, 400, "positive integer"],
        [{ size: "-100" }, 400, "positive integer"],
        [{ format: undefined }, 400, "'format' is required"],
        [{ format: "gif" }, 400, "'format' is not supported"],
        [{ quality: "abc" }, 400, "'quality' must be an integer"],
        [{ quality: "80abc" }, 400, "'quality' must be an integer"],
        [{ quality: "80.5" }, 400, "'quality' must be an integer"],
        [{ quality: "0" }, 400, "range 1-100"],
        [{ quality: "101" }, 400, "range 1-100"],
        [{ src: "https://other.example.com/image.jpg" }, 403, "Forbidden"],
        [{ size: "5000" }, 400, "'size' is not allowed"],
    ] as const)("rejects %j", async (params, status, message) => {
        const response = await request(app.getHttpServer())
            .get("/optimize")
            .query({
                src,
                size: "1920",
                format: "jpeg",
                quality: "80",
                ...params,
            })
            .set("X-Trace-Id", "validation-test")
            .expect(status);
        expect(response.body).toEqual({
            statusCode: status,
            code: status === 403 ? "SOURCE_NOT_ALLOWED" : "INVALID_REQUEST",
            message: expect.stringContaining(message),
            traceId: "validation-test",
        });
        expect(getImage).not.toHaveBeenCalled();
    });

    it.each([
        ["image/avif,image/webp,image/*,*/*;q=0.8", "avif"],
        ["image/avif;q=0.5,IMAGE/WEBP;q=0.9", "webp"],
        ["image/avif;q=0,image/webp,image/*", "webp"],
        ["image/avif;q=0,image/webp;q=0,*/*", "jpeg"],
        ["image/jpeg;q=0,image/*", "png"],
        ["image/*;q=0.9,image/webp;q=0.2", "jpeg"],
        ["*/*", "jpeg"],
        [undefined, "jpeg"],
    ] as const)("negotiates %s as %s", async (accept, format) => {
        const bytes = Buffer.from("original");
        getImage.mockResolvedValue(bytes);
        optimize.mockResolvedValue(Buffer.from("result"));
        const call = request(app.getHttpServer())
            .get("/optimize")
            .query({ src, size: 512, format: "auto", quality: 80 });
        if (accept) call.set("Accept", accept);
        await call
            .expect("Vary", "Accept")
            .expect("Content-Type", `image/${format}`)
            .expect(200);
        expect(optimize).toHaveBeenCalledWith(bytes, 512, format, 80);
    });

    it("rejects unacceptable auto requests before fetching the image", async () => {
        const response = await request(app.getHttpServer())
            .get("/optimize")
            .query({ src, size: 512, format: "auto" })
            .set("Accept", "text/html,image/*;q=0,*/*;q=0.5")
            .expect("Vary", "Accept")
            .expect(406);
        expect(response.body.code).toBe("NOT_ACCEPTABLE");
        expect(getImage).not.toHaveBeenCalled();
    });

    it("preserves percent escapes inside signed source URLs", async () => {
        const signed = `${src}?key=a%2Bb%26c%3D`;
        getImage.mockResolvedValue(Buffer.from("original"));
        optimize.mockResolvedValue(Buffer.from("result"));
        const response = await request(app.getHttpServer())
            .get("/optimize")
            .query({ src: signed, size: 512, format: "webp" })
            .set("Accept", "image/avif")
            .expect("Content-Type", "image/webp")
            .expect(200);
        expect(response.headers.vary).toBeUndefined();
        expect(getImage).toHaveBeenCalledWith(signed);
    });

    it.each([1, 100, undefined])(
        "passes numeric size and quality %s to Sharp",
        async (quality) => {
            const bytes = Buffer.from("original");
            getImage.mockResolvedValue(bytes);
            optimize.mockResolvedValue(Buffer.from("result"));
            await request(app.getHttpServer())
                .get("/optimize")
                .query({ src, size: "512", format: "jpeg", quality })
                .expect(200);
            expect(optimize).toHaveBeenCalledWith(bytes, 512, "jpeg", quality);
        },
    );

    it("returns a safe error and correlates it with the error log", async () => {
        const log = vi
            .spyOn(Logger.prototype, "error")
            .mockImplementation(() => {});
        getImage.mockRejectedValue(new Error("private upstream details"));
        const response = await request(app.getHttpServer())
            .get("/optimize")
            .query({ src, size: 512, format: "jpeg" })
            .expect(500);
        const traceId = response.headers["x-trace-id"];
        expect(traceId).toBeTruthy();
        expect(response.body).toEqual({
            statusCode: 500,
            code: "INTERNAL_ERROR",
            message: "Internal Server Error",
            traceId,
        });
        expect(log).toHaveBeenCalledWith(
            "Request",
            expect.objectContaining({
                status: 500,
                traceId,
                errorType: "INTERNAL_ERROR",
            }),
        );
        expect(JSON.stringify(log.mock.calls)).not.toContain(
            "private upstream details",
        );
    });

    it("logs a rejected request without its source URL or credentials", async () => {
        const log = vi
            .spyOn(Logger.prototype, "warn")
            .mockImplementation(() => {});
        await request(app.getHttpServer())
            .get("/optimize")
            .set("X-Trace-Id", "client-trace")
            .set("Authorization", "Bearer log-secret")
            .query({
                src: `${src}?token=query-secret`,
                size: 512,
                format: "jpeg",
            })
            .expect("X-Trace-Id", "client-trace")
            .expect(403);
        expect(log).toHaveBeenCalledWith(
            "Request",
            expect.objectContaining({
                status: 403,
                traceId: "client-trace",
                path: "/optimize",
            }),
        );
        expect(JSON.stringify(log.mock.calls)).not.toMatch(
            /example\.com|log-secret|query-secret/,
        );
    });

    it("logs timings and byte counts under the supplied request ID", async () => {
        const log = vi
            .spyOn(Logger.prototype, "log")
            .mockImplementation(() => {});
        getImage.mockResolvedValue(Buffer.alloc(120));
        optimize.mockResolvedValue(Buffer.alloc(80));
        await request(app.getHttpServer())
            .get("/optimize")
            .set("X-Request-Id", "image-123")
            .query({ src, size: 512, format: "jpeg" })
            .expect("X-Trace-Id", "image-123")
            .expect(200);
        expect(log).toHaveBeenCalledWith(
            "Request",
            expect.objectContaining({
                status: 200,
                traceId: "image-123",
                format: "jpeg",
                inputBytes: 120,
                outputBytes: 80,
                elapsedMs: expect.any(Number),
                fetchMs: expect.any(Number),
                encodeMs: expect.any(Number),
            }),
        );
    });
});

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types.js";
import { AppModule } from "../../app.module.js";
import { AllowService } from "../../services/allow.service.js";
import { ImgLoaderService } from "../../services/img-loader.service.js";

describe("OptimizeController", () => {
    let app: INestApplication<App>;
    const getImage = vi.fn();
    const src = "https://example.com/image.jpg";

    beforeAll(async () => {
        const fixture = await Test.createTestingModule({ imports: [AppModule] })
            .overrideProvider(AllowService)
            .useValue({
                isAllowedSources: (url: string) => url === src,
                isAllowedSizes: (size: number) => size <= 1920,
            })
            .overrideProvider(ImgLoaderService)
            .useValue({ getImage })
            .compile();
        app = fixture.createNestApplication();
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    it.each([
        [{ src: undefined }, 400, "'src' is required"],
        [{ size: undefined }, 400, "'size' is required"],
        [{ size: "0" }, 400, "positive integer"],
        [{ size: "-100" }, 400, "positive integer"],
        [{ format: undefined }, 400, "'format' is required"],
        [{ format: "gif" }, 400, "'format' is not supported"],
        [{ quality: "abc" }, 400, "'quality' must be an integer"],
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
});

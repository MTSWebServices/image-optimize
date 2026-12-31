import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import sharp from "sharp";
import request from "supertest";
import type { App } from "supertest/types.js";
import { AppModule } from "../src/app.module.js";
import { ImgLoaderService } from "../src/services/img-loader.service.js";

describe("Prometheus metrics (e2e)", () => {
    let app: INestApplication<App>;
    let metrics: string;
    let inputBytes: number;
    let outputBytes: number;

    beforeAll(async () => {
        const png = await sharp({
            create: { width: 200, height: 100, channels: 3, background: "red" },
        })
            .png()
            .toBuffer();
        const fixture = await Test.createTestingModule({ imports: [AppModule] })
            .overrideProvider(ImgLoaderService)
            .useValue({ getImage: async () => png })
            .compile();
        app = fixture.createNestApplication();
        await app.init();
        const client = request(app.getHttpServer());
        const query = {
            src: "https://example.com/image.png",
            size: 100,
            format: "jpeg",
        };
        const first = await client
            .get("/optimize")
            .query(query)
            .set("X-Trace-Id", "metrics-test")
            .expect(200);
        const second = await client
            .get("/optimize")
            .query({ ...query, format: "auto" })
            .set("Accept", "image/jpeg")
            .expect(200);
        inputBytes = png.length * 2;
        outputBytes = first.body.length + second.body.length;
        await client
            .get("/optimize")
            .query({ ...query, format: "invalid-format" })
            .expect(400);
        const response = await client
            .get("/metrics")
            .expect(200)
            .expect("Content-Type", /^text\/plain/);
        metrics = response.text;
    });

    afterAll(async () => {
        await app?.close();
    });

    it("counts successful and rejected requests by format and status", () => {
        expect(metrics).toContain(
            'image_optimize_requests_total{format="jpeg",status="200"} 2\n',
        );
        expect(metrics).toContain(
            'image_optimize_requests_total{format="unknown",status="400"} 1\n',
        );
        expect(metrics).toContain(
            'image_optimize_errors_total{error_type="INVALID_REQUEST"} 1\n',
        );
        expect(metrics).not.toMatch(/invalid-format|example\.com|metrics-test/);
    });

    it.each(["optimize", "fetch", "encode"])(
        "times both successful requests at the %s stage",
        (stage) => {
            expect(metrics).toContain(
                `image_${stage}_duration_seconds_count{format="jpeg"} 2\n`,
            );
        },
    );

    it("counts the actual input and output bytes", () => {
        expect(metrics).toContain(
            `image_input_bytes_sum{format="jpeg"} ${inputBytes}\n`,
        );
        expect(metrics).toContain(
            `image_output_bytes_sum{format="jpeg"} ${outputBytes}\n`,
        );
    });

    it("exposes Sharp active and queue gauges", () => {
        expect(metrics).toMatch(/^image_processing_active \d+$/m);
        expect(metrics).toMatch(/^image_processing_queue_size \d+$/m);
    });
});

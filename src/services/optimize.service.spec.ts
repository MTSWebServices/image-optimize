import sharp from "sharp";
import { appConfig } from "../config/app.config.js";
import { Formats } from "../enums/formats.js";
import { OptimizeService } from "./optimize.service.js";

describe("OptimizeService", () => {
    const service = new OptimizeService(appConfig());
    let png: Buffer;

    beforeAll(async () => {
        png = await sharp({
            create: {
                width: 120,
                height: 60,
                channels: 4,
                background: { r: 100, g: 50, b: 25, alpha: 0.5 },
            },
        })
            .png()
            .toBuffer();
    });

    it.each([
        [60, 60, 30],
        [120, 120, 60],
        [240, 120, 60],
    ])(
        "preserves proportions without enlargement for width %i",
        async (size, width, height) => {
            const image = await service.getOptimizedImage(
                png,
                size,
                Formats.Png,
            );
            expect(await sharp(image).metadata()).toMatchObject({
                width,
                height,
            });
        },
    );

    it.each([
        [6, "red"],
        [8, "blue"],
    ] as const)(
        "applies EXIF orientation %i before resizing",
        async (orientation, top) => {
            // The left half is red, the right half blue. Rotation puts one of them on top.
            const source = await sharp({
                create: {
                    width: 120,
                    height: 60,
                    channels: 3,
                    background: "blue",
                },
            })
                .composite([
                    {
                        input: {
                            create: {
                                width: 60,
                                height: 60,
                                channels: 3,
                                background: "red",
                            },
                        },
                        left: 0,
                        top: 0,
                    },
                ])
                .withMetadata({ orientation })
                .jpeg()
                .toBuffer();
            const image = await service.getOptimizedImage(
                source,
                30,
                Formats.Png,
            );
            const { data, info } = await sharp(image)
                .raw()
                .toBuffer({ resolveWithObject: true });
            expect(info).toMatchObject({ width: 30, height: 60 });
            expect(data[top === "red" ? 0 : 2]).toBeGreaterThan(220);
        },
    );

    it.each([Formats.Png, Formats.Webp])(
        "preserves transparency in %s",
        async (format) => {
            const image = await service.getOptimizedImage(png, 60, format);
            const { data, info } = await sharp(image)
                .raw()
                .toBuffer({ resolveWithObject: true });
            expect(info.channels).toBe(4);
            expect(data[3]).toBeCloseTo(128, -1);
        },
    );

    it("uses the requested JPEG quality", async () => {
        const pixels = Buffer.alloc(128 * 128 * 3).map(
            (_, i) => (i * 73 + (i >> 4)) % 256,
        );
        const image = await sharp(pixels, {
            raw: { width: 128, height: 128, channels: 3 },
        })
            .png()
            .toBuffer();
        const low = await service.getOptimizedImage(
            image,
            128,
            Formats.Jpeg,
            20,
        );
        const high = await service.getOptimizedImage(
            image,
            128,
            Formats.Jpeg,
            90,
        );
        expect(low.length).toBeLessThan(high.length);
    });

    it("rejects an empty input", async () => {
        await expect(
            service.getOptimizedImage(Buffer.alloc(0), 120, Formats.Png),
        ).rejects.toMatchObject({ status: 422 });
    });

    it("rejects a truncated image", async () => {
        await expect(
            service.getOptimizedImage(png.subarray(0, 24), 120, Formats.Png),
        ).rejects.toMatchObject({ status: 422 });
    });

    it("rejects an unsupported format", async () => {
        await expect(
            service.getOptimizedImage(
                Buffer.from("not an image"),
                120,
                Formats.Png,
            ),
        ).rejects.toMatchObject({ status: 415 });
    });

    it("maps Sharp's pixel limit to HTTP 413", async () => {
        vi.spyOn(sharp.prototype, "toBuffer").mockRejectedValueOnce(
            new Error("Input image exceeds pixel limit"),
        );
        await expect(
            service.getOptimizedImage(png, 120, Formats.Png),
        ).rejects.toMatchObject({ status: 413 });
    });

    it("propagates unexpected encoder failures", async () => {
        const error = new Error("encoder failure");
        vi.spyOn(sharp.prototype, "toBuffer").mockRejectedValueOnce(error);
        await expect(
            service.getOptimizedImage(png, 120, Formats.Png),
        ).rejects.toBe(error);
    });
});

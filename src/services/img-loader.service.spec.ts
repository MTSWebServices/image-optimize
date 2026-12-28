import { appConfig } from "../config/app.config.js";
import { ImgLoaderService } from "./img-loader.service.js";

describe("ImgLoaderService", () => {
    const src = "https://cdn.example.com/photo.png";
    const fetchImage = vi.fn<typeof fetch>();
    let service: ImgLoaderService;

    beforeEach(() => {
        vi.stubGlobal("fetch", fetchImage.mockReset());
        service = new ImgLoaderService(appConfig());
    });

    it("preserves image bytes and omits credentials by default", async () => {
        const data = new Uint8Array([0, 128, 255]);
        fetchImage.mockResolvedValue(new Response(data));
        expect(await service.getImage(src)).toEqual(Buffer.from(data));
        const [url, options] = fetchImage.mock.calls[0];
        expect(url).toBe(src);
        expect(new Headers(options?.headers).has("Authorization")).toBe(false);
    });

    it.each([
        ["https://a.example.com/image", "first:one"],
        ["https://b.example.com/image", "second:two"],
        [src, null],
    ] as const)(
        "uses the matching credentials for %s",
        async (url, credentials) => {
            vi.stubEnv(
                "BASIC_AUTHS",
                "https%3A%2F%2Fa.example.com%2F:first:one,https%3A%2F%2Fb.example.com%2F:second:two",
            );
            fetchImage.mockResolvedValue(new Response("image"));
            await new ImgLoaderService(appConfig()).getImage(url);
            const headers = new Headers(fetchImage.mock.calls[0][1]?.headers);
            expect(headers.get("Authorization")).toBe(
                credentials
                    ? `Basic ${Buffer.from(credentials).toString("base64")}`
                    : null,
            );
        },
    );

    it.each([
        [404, 404],
        [408, 504],
        [504, 504],
        [500, 502],
        [503, 502],
    ])(
        "maps upstream HTTP %i to %i and releases the body",
        async (status, expected) => {
            const response = new Response("error", { status });
            fetchImage.mockResolvedValue(response);
            await expect(service.getImage(src)).rejects.toMatchObject({
                status: expected,
            });
            expect(response.bodyUsed).toBe(true);
        },
    );

    it.each([
        [new TypeError("Network failure"), 502],
        [new DOMException("Timeout", "TimeoutError"), 504],
        [Object.assign(new Error(), { code: "ETIMEDOUT" }), 504],
        [
            new TypeError("fetch failed", {
                cause: Object.assign(new Error(), {
                    code: "UND_ERR_CONNECT_TIMEOUT",
                }),
            }),
            504,
        ],
        [
            new TypeError("fetch failed", {
                cause: new Error("connection failed"),
            }),
            502,
        ],
    ] as const)("maps %s to %i", async (error, status) => {
        fetchImage.mockRejectedValue(error);
        await expect(service.getImage(src)).rejects.toMatchObject({ status });
    });
});

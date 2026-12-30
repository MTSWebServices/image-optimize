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

    afterEach(async () => service.onModuleDestroy());

    it.each([
        "http://127.0.0.1/photo",
        "http://[::1]/photo",
        "http://192.168.0.1/photo",
        "https://user:pass@example.com/",
    ])("rejects %s before fetch", async (url) => {
        await expect(service.getImage(url)).rejects.toMatchObject({
            status: 403,
        });
        expect(fetchImage).not.toHaveBeenCalled();
    });

    it("enforces DNS policy through the actual HTTP client", async () => {
        vi.unstubAllGlobals();
        await expect(
            service.getImage("http://localhost/photo"),
        ).rejects.toMatchObject({ status: 403 });
    });

    it("permits an exact private origin without broadening the public list", async () => {
        vi.stubEnv("ALLOW_SOURCES", "https://cdn.test");
        vi.stubEnv("ALLOW_PRIVATE_SOURCES", "https://10.1.1.1/assets/");
        service = new ImgLoaderService(appConfig());
        fetchImage.mockResolvedValue(new Response("image"));
        await service.getImage("https://10.1.1.1/assets/a.png");
        await expect(
            service.getImage("https://10.1.1.1/other"),
        ).rejects.toMatchObject({ status: 403 });
        expect(fetchImage).toHaveBeenCalledTimes(1);
    });

    it("checks every redirect and never forwards credentials to another origin", async () => {
        vi.stubEnv("BASIC_AUTHS", "https%3A%2F%2Fcdn.example.com:user:pass");
        service = new ImgLoaderService(appConfig());
        fetchImage
            .mockResolvedValueOnce(
                Response.redirect("https://other.example.com/img"),
            )
            .mockResolvedValueOnce(Response.redirect("http://127.0.0.1/img"));
        await expect(service.getImage(src)).rejects.toMatchObject({
            status: 403,
        });
        expect(fetchImage).toHaveBeenCalledTimes(2);
        const [first, second] = fetchImage.mock.calls;
        expect(first[1]?.redirect).toBe("manual");
        expect(first[1]?.signal).toBe(second[1]?.signal);
        expect(first[1]?.headers).toBeDefined();
        expect(second[1]?.headers).toBeUndefined();
    });

    it("respects a zero redirect budget", async () => {
        service = new ImgLoaderService({
            ...appConfig(),
            fetchMaxRedirects: 0,
        });
        fetchImage.mockResolvedValue(Response.redirect(src));
        await expect(service.getImage(src)).rejects.toMatchObject({
            status: 502,
        });
        expect(fetchImage).toHaveBeenCalledTimes(1);
    });

    it("bounds both advertised and streamed bytes", async () => {
        service = new ImgLoaderService({ ...appConfig(), fetchMaxSize: 3 });
        const cancel = vi.fn();
        const stream = new ReadableStream({
            start(controller) {
                controller.enqueue(new Uint8Array(2));
                controller.enqueue(new Uint8Array(2));
            },
            cancel,
        });
        fetchImage
            .mockResolvedValueOnce(
                new Response("a", { headers: { "content-length": "4" } }),
            )
            .mockResolvedValueOnce(new Response(stream))
            .mockResolvedValueOnce(new Response("abc"));
        await expect(service.getImage(src)).rejects.toMatchObject({
            status: 413,
        });
        await expect(service.getImage(src)).rejects.toMatchObject({
            status: 413,
        });
        expect(cancel).toHaveBeenCalled();
        expect(await service.getImage(src)).toEqual(Buffer.from("abc"));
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

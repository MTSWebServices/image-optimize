import { appConfig } from "./app.config.js";

describe("appConfig", () => {
    it("requires explicit source configuration", () => {
        vi.stubEnv("ALLOW_SOURCES", undefined);
        expect(() => appConfig()).toThrow("ALLOW_SOURCES");
    });

    it("uses safe defaults for explicit public wildcard mode", () => {
        for (const key of [
            "PORT",
            "SHARP_CONCURRENCY",
            "ALLOW_SIZES",
            "ALLOW_PRIVATE_SOURCES",
            "FETCH_TIMEOUT",
            "FETCH_MAX_SIZE",
            "FETCH_MAX_REDIRECTS",
            "BASIC_AUTHS",
        ]) {
            vi.stubEnv(key, undefined);
        }
        expect(appConfig()).toEqual({
            port: 3000,
            sharpConcurrency: 0,
            sizes: [{ min: 100, max: 1920 }],
            sources: null,
            privateSources: [],
            fetchTimeout: 15000,
            fetchMaxSize: 20971520,
            fetchMaxRedirects: 5,
            basicAuths: [],
        });
    });

    it("parses port and Sharp concurrency as numbers", () => {
        vi.stubEnv("PORT", "8080");
        vi.stubEnv("SHARP_CONCURRENCY", "2");
        expect(appConfig()).toMatchObject({ port: 8080, sharpConcurrency: 2 });
    });

    it("decodes source URLs and Basic Auth fields separately", () => {
        const prefix = "https://cdn.example.com/photos/";
        const encoded = encodeURIComponent(prefix);
        vi.stubEnv("ALLOW_SOURCES", `${encoded}, https://images.example.com/`);
        vi.stubEnv("BASIC_AUTHS", `${encoded}:test%40example.com:a%3Ab%2Cc`);
        expect(appConfig()).toMatchObject({
            sources: [
                { host: "cdn.example.com", path: "/photos/" },
                { host: "images.example.com", path: "/" },
            ],
            basicAuths: [
                {
                    rule: { host: "cdn.example.com", path: "/photos/" },
                    authorization: `Basic ${Buffer.from("test@example.com:a:b,c").toString("base64")}`,
                },
            ],
        });
    });

    it.each([
        ["PORT", "0"],
        ["PORT", "65536"],
        ["PORT", "8000px"],
        ["SHARP_CONCURRENCY", "-1"],
        ["SHARP_CONCURRENCY", "1.5"],
        ["ALLOW_SIZES", "1920-100"],
        ["ALLOW_SIZES", "0"],
        ["ALLOW_SIZES", "320,,640"],
        ["ALLOW_SOURCES", "not-a-url"],
        ["ALLOW_SOURCES", "ftp://example.com/"],
        ["ALLOW_SOURCES", "%ZZ"],
        ["ALLOW_SOURCES", " "],
        ["ALLOW_SOURCES", "https://a.example.com,*"],
        ["ALLOW_SOURCES", "https://a*.example.com"],
        ["ALLOW_SOURCES", "https://*.com"],
        ["ALLOW_SOURCES", "https://user:pass@example.com/"],
        ["ALLOW_SOURCES", "https://example.com/?token=test"],
        ["ALLOW_PRIVATE_SOURCES", "*"],
        ["ALLOW_PRIVATE_SOURCES", "https://*.internal.example.com"],
        ["BASIC_AUTHS", "https%3A%2F%2F*.example.com:login:password"],
        ["FETCH_TIMEOUT", "0"],
        ["FETCH_MAX_SIZE", "-2"],
        ["FETCH_MAX_REDIRECTS", "21"],
        ["BASIC_AUTHS", "missing-fields"],
        ["BASIC_AUTHS", "https%3A%2F%2Fexample.com%2F::test"],
        ["BASIC_AUTHS", "https%3A%2F%2Fexample.com%2F:user:%ZZ"],
    ])("rejects %s=%s at startup", (key, value) => {
        vi.stubEnv(key, value);
        expect(() => appConfig()).toThrow(key);
    });
});

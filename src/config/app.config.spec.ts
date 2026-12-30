import { appConfig } from "./app.config.js";

describe("appConfig", () => {
    it("uses defaults when no settings are provided", () => {
        for (const key of [
            "PORT",
            "SHARP_CONCURRENCY",
            "ALLOW_SIZES",
            "ALLOW_SOURCES",
            "BASIC_AUTHS",
        ]) {
            vi.stubEnv(key, undefined);
        }
        expect(appConfig()).toEqual({
            port: 3000,
            sharpConcurrency: 0,
            sizes: [{ min: 100, max: 1920 }],
            sources: null,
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
            sources: [prefix, "https://images.example.com/"],
            basicAuths: [
                {
                    prefix,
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
        ["BASIC_AUTHS", "missing-fields"],
        ["BASIC_AUTHS", "https%3A%2F%2Fexample.com%2F::test"],
        ["BASIC_AUTHS", "https%3A%2F%2Fexample.com%2F:user:%ZZ"],
    ])("rejects %s=%s at startup", (key, value) => {
        vi.stubEnv(key, value);
        expect(() => appConfig()).toThrow(key);
    });
});

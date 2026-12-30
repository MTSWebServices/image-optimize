import { appConfig } from "../config/app.config.js";
import { AllowService } from "./allow.service.js";

describe("AllowService", () => {
    it.each([
        ["100-1920", 99, false],
        ["100-1920", 100, true],
        ["100-1920", 1920, true],
        ["100-1920", 1921, false],
        ["512", 512, true],
        ["320,640", 320, true],
        ["320,640", 500, false],
        ["320, 640, 1024-1920", 1200, true],
        ["320, 640, 1024-1920", 800, false],
        ["*", 4000, true],
    ] as const)("ALLOW_SIZES=%s, width=%i: %s", (rule, width, expected) => {
        vi.stubEnv("ALLOW_SIZES", rule);
        expect(new AllowService(appConfig()).isAllowedSizes(width)).toBe(
            expected,
        );
    });

    it("allows all sources in wildcard mode", () => {
        expect(
            new AllowService(appConfig()).isAllowedSources(
                "https://example.com/photo",
            ),
        ).toBe(true);
    });

    it("matches configured prefixes including their paths", () => {
        vi.stubEnv(
            "ALLOW_SOURCES",
            "https://a.example.com/,https://b.example.com/photos/",
        );
        const service = new AllowService(appConfig());
        expect(service.isAllowedSources("https://a.example.com/image")).toBe(
            true,
        );
        expect(
            service.isAllowedSources("https://b.example.com/photos/image"),
        ).toBe(true);
        expect(
            service.isAllowedSources("https://b.example.com/other/image"),
        ).toBe(false);
    });
});

import { registerAs, type ConfigType } from "@nestjs/config";

function integer(name: string, value: string, min: number, max: number) {
    const number = Number(value);
    if (!/^\d+$/.test(value) || number < min || number > max) {
        throw new Error(`${name} must be an integer between ${min} and ${max}`);
    }
    return number;
}

function parseSizes(value: string) {
    if (value === "*") return null;
    return value.split(",").map((entry) => {
        const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(entry.trim());
        if (!match) throw new Error("Invalid ALLOW_SIZES entry");
        const min = integer(
            "ALLOW_SIZES",
            match[1],
            1,
            Number.MAX_SAFE_INTEGER,
        );
        const max = integer(
            "ALLOW_SIZES",
            match[2] ?? match[1],
            min,
            Number.MAX_SAFE_INTEGER,
        );
        return { min, max };
    });
}

function decode(value: string, name: string) {
    try {
        return decodeURIComponent(value);
    } catch {
        throw new Error(`Invalid URL encoding in ${name}`);
    }
}

function source(value: string, name: string) {
    const prefix = decode(value.trim(), name);
    if (
        !URL.canParse(prefix) ||
        !["http:", "https:"].includes(new URL(prefix).protocol)
    ) {
        throw new Error(`Expected an HTTP(S) URL in ${name}`);
    }
    return prefix;
}

function parseAuth(value: string) {
    const parts = value.trim().split(":");
    if (parts.length !== 3 || !parts[1]) {
        throw new Error("Expected URL:login:password in BASIC_AUTHS");
    }
    const prefix = source(parts[0], "BASIC_AUTHS");
    const login = decode(parts[1], "BASIC_AUTHS");
    const password = decode(parts[2], "BASIC_AUTHS");
    const credentials = Buffer.from(`${login}:${password}`).toString("base64");
    return { prefix, authorization: `Basic ${credentials}` };
}

export const appConfig = registerAs("app", () => {
    const { PORT, SHARP_CONCURRENCY, ALLOW_SIZES, ALLOW_SOURCES, BASIC_AUTHS } =
        process.env;
    return {
        port: integer("PORT", PORT ?? "3000", 1, 65535),
        sharpConcurrency: integer(
            "SHARP_CONCURRENCY",
            SHARP_CONCURRENCY ?? "0",
            0,
            2147483647,
        ),
        sizes: parseSizes(ALLOW_SIZES ?? "100-1920"),
        sources:
            ALLOW_SOURCES === undefined || ALLOW_SOURCES === "*"
                ? null
                : ALLOW_SOURCES.split(",").map((value) =>
                      source(value, "ALLOW_SOURCES"),
                  ),
        basicAuths: BASIC_AUTHS ? BASIC_AUTHS.split(",").map(parseAuth) : [],
    };
});

export type AppConfig = ConfigType<typeof appConfig>;

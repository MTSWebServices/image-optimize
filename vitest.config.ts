import { defineConfig } from "vitest/config";

export default defineConfig({
    // Resolves the path aliases declared in tsconfig.json, including the ones
    // added by `nest g library`. Requires Vite 8, which ships this option.
    resolve: { tsconfigPaths: true },
    test: {
        globals: true,
        root: "./",
        include: ["src/**/*.spec.ts"],
        env: {
            PORT: "3000",
            SHARP_CONCURRENCY: "0",
            ALLOW_SIZES: "100-1920",
            ALLOW_SOURCES: "*",
            ALLOW_PRIVATE_SOURCES: "",
            FETCH_TIMEOUT: "15000",
            FETCH_MAX_SIZE: "20971520",
            FETCH_MAX_REDIRECTS: "5",
            BASIC_AUTHS: "",
        },
        unstubEnvs: true,
        unstubGlobals: true,
        restoreMocks: true,
    },
});

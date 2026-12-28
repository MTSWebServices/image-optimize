import { defineConfig } from "vitest/config";
import base from "./vitest.config.js";
import e2e from "./vitest.config.e2e.js";

export default defineConfig({
    ...base,
    test: {
        ...base.test,
        include: [...(base.test?.include ?? []), ...(e2e.test?.include ?? [])],
        coverage: {
            provider: "v8",
            include: ["src/**/*.ts"],
            exclude: ["src/**/*.spec.ts", "src/main.ts"],
            thresholds: {
                statements: 90,
                branches: 85,
                functions: 90,
                lines: 90,
            },
        },
    },
});

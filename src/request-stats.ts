import { AsyncLocalStorage } from "node:async_hooks";
import type { Formats } from "./enums/formats.js";

export interface RequestStats {
    traceId: string;
    format?: Formats;
    errorType?: string;
    fetchMs?: number;
    encodeMs?: number;
    inputBytes?: number;
    outputBytes?: number;
}

export const requestStats = new AsyncLocalStorage<RequestStats>();

export async function measureImageStep(
    step: "fetch" | "encode",
    run: () => Promise<Buffer>,
) {
    const stats = requestStats.getStore();
    if (!stats) return run();
    const start = performance.now();
    try {
        const result = await run();
        stats[step === "fetch" ? "inputBytes" : "outputBytes"] = result.length;
        return result;
    } finally {
        stats[step === "fetch" ? "fetchMs" : "encodeMs"] =
            performance.now() - start;
    }
}

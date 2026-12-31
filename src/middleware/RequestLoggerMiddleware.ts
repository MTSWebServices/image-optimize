import { Injectable, Logger, type NestMiddleware } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { Formats } from "../enums/formats.js";
import { requestStats, type RequestStats } from "../request-stats.js";
import { MetricsService } from "../services/metrics.service.js";

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
    private readonly logger = new Logger("HTTP");

    constructor(private readonly metrics: MetricsService) {}

    use(request: Request, response: Response, next: NextFunction): void {
        const start = performance.now();
        const id = request.get("x-trace-id") || request.get("x-request-id");
        const traceId = id && /^[\w.-]{1,128}$/.test(id) ? id : randomUUID();
        const stats: RequestStats = { traceId };
        const path = request.originalUrl.split("?", 1)[0];
        const isImage =
            /^(GET|HEAD)$/.test(request.method) &&
            /^\/optimize\/?$/i.test(path);
        const requestedFormat = isImage
            ? (Object.values(Formats).find(
                  (value) => value === request.query.format,
              ) ?? "unknown")
            : undefined;
        response.setHeader("X-Trace-Id", traceId);
        response.once("close", () => {
            const elapsedMs = performance.now() - start;
            const status = response.writableFinished
                ? response.statusCode
                : 499;
            if (status === 499) stats.errorType = "CLIENT_CLOSED";
            const format = stats.format ?? requestedFormat;
            if (format) this.metrics.record(format, status, elapsedMs, stats);

            const level =
                status >= 500 ? "error" : status >= 400 ? "warn" : "log";
            this.logger[level]("Request", {
                method: request.method,
                path,
                status,
                format,
                elapsedMs,
                ...stats,
            });
        });
        requestStats.run(stats, next);
    }
}

import {
    type ArgumentsHost,
    Catch,
    type ExceptionFilter,
    HttpException,
    HttpStatus,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { STATUS_CODES } from "node:http";
import type { Response } from "express";
import { requestStats } from "../request-stats.js";

const codes: Record<number, string> = {
    400: "INVALID_REQUEST",
    403: "SOURCE_NOT_ALLOWED",
    404: "NOT_FOUND",
    406: "NOT_ACCEPTABLE",
    413: "IMAGE_TOO_LARGE",
    415: "UNSUPPORTED_IMAGE_TYPE",
    422: "INVALID_IMAGE",
    429: "TOO_MANY_REQUESTS",
    500: "INTERNAL_ERROR",
    502: "IMAGE_FETCH_FAILED",
    503: "SERVICE_UNAVAILABLE",
    504: "IMAGE_FETCH_TIMEOUT",
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
    catch(error: unknown, host: ArgumentsHost) {
        const response = host.switchToHttp().getResponse<Response>();
        if (response.headersSent) return response.end();
        const statusCode =
            error instanceof HttpException
                ? error.getStatus()
                : HttpStatus.INTERNAL_SERVER_ERROR;
        const code = codes[statusCode] ?? "HTTP_ERROR";
        const stats = requestStats.getStore();
        if (stats) stats.errorType = code;
        const traceId = stats?.traceId ?? randomUUID();
        let message = STATUS_CODES[statusCode] ?? "Request failed";
        if (statusCode === 400 && error instanceof HttpException) {
            const body = error.getResponse();
            if (typeof body === "object" && "message" in body) {
                message = Array.isArray(body.message)
                    ? body.message.join(" ")
                    : String(body.message);
            }
        }
        response.setHeader("X-Trace-Id", traceId);
        response
            .status(statusCode)
            .json({ statusCode, code, message, traceId });
    }
}

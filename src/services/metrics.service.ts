import { Injectable } from "@nestjs/common";
import {
    collectDefaultMetrics,
    Counter,
    Gauge,
    Histogram,
    Registry,
} from "@prometheus-io/client";
import sharp from "sharp";
import { Formats } from "../enums/formats.js";
import type { RequestStats } from "../request-stats.js";

const byteBuckets = [
    1024, 4096, 16384, 65536, 262144, 1048576, 4194304, 16777216, 67108864,
];

@Injectable()
export class MetricsService {
    readonly registry = new Registry();
    private readonly registers = [this.registry];
    private readonly requests = new Counter({
        registers: this.registers,
        name: "image_optimize_requests_total",
        help: "Completed image requests by output format and HTTP status",
        labelNames: ["format", "status"],
    });
    private readonly errors = new Counter({
        registers: this.registers,
        name: "image_optimize_errors_total",
        help: "Failed image requests by error code",
        labelNames: ["error_type"],
    });
    private readonly duration = this.histogram(
        "image_optimize_duration_seconds",
        "Total image request time",
    );
    private readonly fetch = this.histogram(
        "image_fetch_duration_seconds",
        "Source download time",
    );
    private readonly encode = this.histogram(
        "image_encode_duration_seconds",
        "Sharp processing time",
    );
    private readonly input = this.histogram(
        "image_input_bytes",
        "Downloaded image bytes",
        byteBuckets,
    );
    private readonly output = this.histogram(
        "image_output_bytes",
        "Encoded image bytes",
        byteBuckets,
    );

    constructor() {
        collectDefaultMetrics({
            register: this.registry,
            eventLoopMonitoringPrecision: 100,
        });
        new Gauge({
            registers: this.registers,
            name: "image_processing_active",
            help: "Images being processed by Sharp",
            collect() {
                this.set(sharp.counters().process);
            },
        });
        new Gauge({
            registers: this.registers,
            name: "image_processing_queue_size",
            help: "Tasks waiting in the Sharp queue",
            collect() {
                this.set(sharp.counters().queue);
            },
        });
    }

    private histogram(name: string, help: string, buckets?: number[]) {
        return new Histogram({
            registers: this.registers,
            name,
            help,
            labelNames: ["format"],
            ...(buckets && { buckets }),
        });
    }

    record(
        format: Formats | "unknown",
        status: number,
        elapsedMs: number,
        stats: RequestStats,
    ) {
        this.requests.inc({ format, status });
        this.duration.observe({ format }, elapsedMs / 1000);
        if (stats.errorType) this.errors.inc({ error_type: stats.errorType });
        if (stats.fetchMs !== undefined)
            this.fetch.observe({ format }, stats.fetchMs / 1000);
        if (stats.encodeMs !== undefined)
            this.encode.observe({ format }, stats.encodeMs / 1000);
        if (stats.inputBytes !== undefined)
            this.input.observe({ format }, stats.inputBytes);
        if (stats.outputBytes !== undefined)
            this.output.observe({ format }, stats.outputBytes);
    }
}

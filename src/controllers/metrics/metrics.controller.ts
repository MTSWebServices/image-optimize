import { Controller, Response, Get } from "@nestjs/common";
import type { Response as EResponse } from "express";
import { MetricsService } from "../../services/metrics.service.js";

@Controller("metrics")
export class MetricsController {
    constructor(private readonly metrics: MetricsService) {}

    @Get()
    public async getMetrics(@Response() response: EResponse) {
        const register = this.metrics.registry;
        return response
            .set("Content-Type", register.contentType)
            .send(await register.metrics());
    }
}

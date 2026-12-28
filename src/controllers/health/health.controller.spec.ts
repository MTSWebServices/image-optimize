import { ServiceUnavailableException } from "@nestjs/common";
import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
    it("is live and ready before shutdown", () => {
        const health = new HealthController();
        expect(health.live()).toEqual({ status: "ok" });
        expect(health.ready()).toEqual({ status: "ok" });
    });

    it("stops accepting traffic but stays live during graceful shutdown", () => {
        const health = new HealthController();
        health.beforeApplicationShutdown();
        expect(() => health.ready()).toThrow(ServiceUnavailableException);
        expect(health.live()).toEqual({ status: "ok" });
    });
});

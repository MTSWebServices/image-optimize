import {
    Controller,
    Get,
    ServiceUnavailableException,
    type BeforeApplicationShutdown,
} from "@nestjs/common";

@Controller("health")
export class HealthController implements BeforeApplicationShutdown {
    private shuttingDown = false;

    @Get("live")
    live() {
        return { status: "ok" };
    }

    @Get("ready")
    ready() {
        if (this.shuttingDown) throw new ServiceUnavailableException();
        return { status: "ok" };
    }

    beforeApplicationShutdown() {
        this.shuttingDown = true;
    }
}

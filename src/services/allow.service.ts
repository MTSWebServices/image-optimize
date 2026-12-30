import { Inject, Injectable } from "@nestjs/common";
import { appConfig, type AppConfig } from "../config/app.config.js";

@Injectable()
export class AllowService {
    constructor(@Inject(appConfig.KEY) private readonly config: AppConfig) {}

    isAllowedSizes(size: number): boolean {
        return (
            this.config.sizes?.some(
                ({ min, max }) => min <= size && size <= max,
            ) ?? true
        );
    }

    isAllowedSources(src: string): boolean {
        return (
            this.config.sources?.some((prefix) => src.startsWith(prefix)) ??
            true
        );
    }
}

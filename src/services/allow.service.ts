import { Inject, Injectable } from "@nestjs/common";
import { appConfig, type AppConfig } from "../config/app.config.js";
import { matchesSource } from "../config/source.js";

export function sourceAccess(url: URL, config: AppConfig) {
    if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
    )
        return null;
    if (config.privateSources.some((rule) => matchesSource(url, rule)))
        return "private";
    if (
        !config.sources ||
        config.sources.some((rule) => matchesSource(url, rule))
    )
        return "public";
    return null;
}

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
        const url = URL.parse(src);
        return !!url && sourceAccess(url, this.config) !== null;
    }
}

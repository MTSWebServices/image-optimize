import {
    BadGatewayException,
    ForbiddenException,
    GatewayTimeoutException,
    HttpException,
    Inject,
    Injectable,
    type OnModuleDestroy,
    NotFoundException,
    PayloadTooLargeException,
} from "@nestjs/common";
import { appConfig, type AppConfig } from "../config/app.config.js";
import { matchesSource } from "../config/source.js";
import { sourceAccess } from "./allow.service.js";
import { checkLiteral, sourceAgent } from "./source-network.js";

@Injectable()
export class ImgLoaderService implements OnModuleDestroy {
    private readonly agents = {
        public: sourceAgent("public"),
        private: sourceAgent("private"),
    };

    constructor(@Inject(appConfig.KEY) private readonly config: AppConfig) {}

    async onModuleDestroy() {
        await Promise.all(
            Object.values(this.agents).map((agent) => agent.destroy()),
        );
    }

    async getImage(src: string): Promise<Buffer> {
        const signal = AbortSignal.timeout(this.config.fetchTimeout);
        let url = new URL(src);
        try {
            for (let redirects = 0; ; redirects++) {
                const access = sourceAccess(url, this.config);
                if (!access) throw new ForbiddenException();
                checkLiteral(url, access);
                const auth = this.config.basicAuths.find(({ rule }) =>
                    matchesSource(url, rule),
                );
                const options = {
                    signal,
                    dispatcher: this.agents[access],
                    redirect: "manual" as const,
                    headers: auth
                        ? { Authorization: auth.authorization }
                        : undefined,
                };
                const response = await fetch(url.href, options);
                if (response.ok)
                    return await readImage(response, this.config.fetchMaxSize);
                await response.body?.cancel();
                if (response.status === 404) throw new NotFoundException();
                if (response.status === 408 || response.status === 504)
                    throw new GatewayTimeoutException();
                const location = response.headers.get("location");
                if (
                    !location ||
                    ![301, 302, 303, 307, 308].includes(response.status) ||
                    redirects >= this.config.fetchMaxRedirects
                ) {
                    throw new BadGatewayException();
                }
                url = new URL(location, url);
            }
        } catch (error) {
            if (error instanceof HttpException) throw error;
            if (
                error instanceof Error &&
                error.cause instanceof ForbiddenException
            )
                throw error.cause;
            if (
                signal.aborted ||
                isTimeout(error) ||
                (error instanceof Error && isTimeout(error.cause))
            ) {
                throw new GatewayTimeoutException();
            }
            throw new BadGatewayException();
        }
    }
}

async function readImage(response: Response, limit: number) {
    if (Number(response.headers.get("content-length")) > limit) {
        await response.body?.cancel();
        throw new PayloadTooLargeException();
    }
    if (!response.body) return Buffer.alloc(0);
    let length = 0;
    const chunks: Uint8Array[] = [];
    for await (const chunk of response.body) {
        length += chunk.byteLength;
        if (length > limit) throw new PayloadTooLargeException();
        chunks.push(chunk);
    }
    return Buffer.concat(chunks, length);
}

function isTimeout(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    return (
        error.name === "TimeoutError" ||
        ("code" in error &&
            [
                "ETIMEDOUT",
                "UND_ERR_CONNECT_TIMEOUT",
                "UND_ERR_HEADERS_TIMEOUT",
                "UND_ERR_BODY_TIMEOUT",
            ].includes(String(error.code)))
    );
}

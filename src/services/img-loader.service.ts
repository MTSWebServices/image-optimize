import {
    BadGatewayException,
    GatewayTimeoutException,
    Inject,
    Injectable,
    NotFoundException,
} from "@nestjs/common";
import { appConfig, type AppConfig } from "../config/app.config.js";

@Injectable()
export class ImgLoaderService {
    constructor(@Inject(appConfig.KEY) private readonly config: AppConfig) {}

    async getImage(src: string): Promise<Buffer> {
        const auth = this.config.basicAuths.find(({ prefix }) =>
            src.startsWith(prefix),
        );
        let response: Response;
        try {
            response = await fetch(src, {
                headers: auth
                    ? { Authorization: auth.authorization }
                    : undefined,
            });
            if (response.ok) return Buffer.from(await response.arrayBuffer());
            await response.body?.cancel();
        } catch (error) {
            if (
                isTimeout(error) ||
                (error instanceof Error && isTimeout(error.cause))
            ) {
                throw new GatewayTimeoutException();
            }
            throw new BadGatewayException();
        }

        if (response.status === 404) throw new NotFoundException();
        if (response.status === 408 || response.status === 504)
            throw new GatewayTimeoutException();
        throw new BadGatewayException();
    }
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

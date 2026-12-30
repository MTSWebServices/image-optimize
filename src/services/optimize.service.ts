import {
    Inject,
    Injectable,
    PayloadTooLargeException,
    UnsupportedMediaTypeException,
    UnprocessableEntityException,
} from "@nestjs/common";
import sharp from "sharp";
import { appConfig, type AppConfig } from "../config/app.config.js";
import type { Formats } from "../enums/formats.js";

@Injectable()
export class OptimizeService {
    constructor(@Inject(appConfig.KEY) config: AppConfig) {
        sharp.concurrency(config.sharpConcurrency);
    }

    public async getOptimizedImage(
        imgBuffer: Buffer,
        width: number,
        format: Formats,
        quality?: number,
    ): Promise<Buffer> {
        if (!imgBuffer.length) throw new UnprocessableEntityException();
        try {
            return await sharp(imgBuffer)
                .autoOrient()
                .resize({ width, withoutEnlargement: true })
                [format]({ quality })
                .toBuffer();
        } catch (error) {
            // Sharp reports decoder failures as plain errors, without stable codes.
            if (!(error instanceof Error)) throw error;
            if (/exceeds pixel limit/i.test(error.message))
                throw new PayloadTooLargeException();
            if (/unsupported image format/i.test(error.message))
                throw new UnsupportedMediaTypeException();
            if (
                /corrupt|invalid image|premature end|truncated|read error|bad seek|unexpected end|unable to read/i.test(
                    error.message,
                )
            ) {
                throw new UnprocessableEntityException();
            }
            throw error;
        }
    }
}

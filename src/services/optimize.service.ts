import { Injectable } from "@nestjs/common";
import sharp from "sharp";
import type { Formats } from "../enums/formats.js";

@Injectable()
export class OptimizeService {
    public async getOptimizedImage(
        imgBuffer: Buffer,
        width: number,
        format: Formats,
        quality?: number,
    ): Promise<Buffer> {
        const img = sharp(imgBuffer);
        const { width: sourceWidth } = await img.metadata();

        // Math.min prevent grow image to biggest width
        img.resize({ width: Math.min(sourceWidth, width) });

        return await img[format]({ quality }).toBuffer();
    }
}

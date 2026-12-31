import {
    BadRequestException,
    Controller,
    ForbiddenException,
    Get,
    NotAcceptableException,
    Query,
    Req,
    Res,
    StreamableFile,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { OptimizeQueryDto } from "../../dto/optimize-query.dto.js";
import { Formats } from "../../enums/formats.js";
import { measureImageStep, requestStats } from "../../request-stats.js";
import { OptimizeService } from "../../services/optimize.service.js";
import { AllowService } from "../../services/allow.service.js";
import { ImgLoaderService } from "../../services/img-loader.service.js";

function negotiateFormat(request: Request, src: string): Formats {
    // Wildcards alone don't indicate support for modern codecs.
    const advertised = request.accepts().map((type) => type.toLowerCase());
    const candidates = [Formats.Avif, Formats.Webp].filter((format) =>
        advertised.includes(`image/${format}`),
    );
    // Prefer a transparency-safe fallback unless the source is a JPEG.
    if (/\.jpe?g$/i.test(new URL(src).pathname)) {
        candidates.push(Formats.Jpeg, Formats.Png);
    } else {
        candidates.push(Formats.Png, Formats.Jpeg);
    }
    const selected = request.accepts(candidates.map((type) => `image/${type}`));
    const format = candidates.find((type) => selected === `image/${type}`);
    if (!format) throw new NotAcceptableException();
    return format;
}

@Controller("optimize")
export class OptimizeController {
    constructor(
        private readonly optimizeService: OptimizeService,
        private readonly imgLoaderService: ImgLoaderService,
        private readonly allowService: AllowService,
    ) {}

    @Get()
    async getPreview(
        @Query() query: OptimizeQueryDto,
        @Req() request: Request,
        @Res({ passthrough: true }) response: Response,
    ): Promise<StreamableFile> {
        const { src, size, quality } = query;
        // Express has already decoded the outer query. Preserve signed URLs.
        if (/%(?![\da-f]{2})/i.test(src)) {
            throw new BadRequestException("Invalid 'src' encoding.");
        }
        if (!this.allowService.isAllowedSources(src))
            throw new ForbiddenException();
        if (!this.allowService.isAllowedSizes(size)) {
            throw new BadRequestException("Parameter 'size' is not allowed.");
        }

        let { format } = query;
        if (format === "auto") {
            response.vary("Accept");
            format = negotiateFormat(request, src);
            const stats = requestStats.getStore();
            if (stats) stats.format = format;
        }
        const image = await measureImageStep("fetch", () =>
            this.imgLoaderService.getImage(src),
        );
        const result = await measureImageStep("encode", () =>
            this.optimizeService.getOptimizedImage(
                image,
                size,
                format,
                quality,
            ),
        );
        return new StreamableFile(result, { type: `image/${format}` });
    }
}

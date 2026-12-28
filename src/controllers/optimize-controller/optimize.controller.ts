import {
    BadRequestException,
    Controller,
    ForbiddenException,
    Get,
    Query,
    StreamableFile,
} from "@nestjs/common";
import { OptimizeQueryDto } from "../../dto/optimize-query.dto.js";
import { measureImageStep } from "../../request-stats.js";
import { OptimizeService } from "../../services/optimize.service.js";
import { AllowService } from "../../services/allow.service.js";
import { ImgLoaderService } from "../../services/img-loader.service.js";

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
    ): Promise<StreamableFile> {
        const { size, format, quality } = query;
        let src: string;
        try {
            src = decodeURIComponent(query.src);
        } catch {
            throw new BadRequestException("Invalid 'src' encoding.");
        }
        if (!this.allowService.isAllowedSources(src))
            throw new ForbiddenException();
        if (!this.allowService.isAllowedSizes(size)) {
            throw new BadRequestException("Parameter 'size' is not allowed.");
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

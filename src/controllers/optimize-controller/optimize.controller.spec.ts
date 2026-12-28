import { Test, TestingModule } from "@nestjs/testing";
import { OptimizeController } from "./optimize.controller.js";
import { OptimizeService } from "../../services/optimize.service.js";
import { AllowService } from "../../services/allow.service.js";
import { ImgLoaderService } from "../../services/img-loader.service.js";
import { BadRequestException } from "@nestjs/common";
import type { Response } from "express";
import type { Mocked } from "vitest";

describe("OptimizeController", () => {
    let optimizeController: OptimizeController;
    let mockAllowService: Mocked<AllowService>;

    beforeEach(async () => {
        mockAllowService = {
            isAllowedSources: vi.fn(),
            isAllowedSizes: vi.fn(),
        };

        const mockImgLoaderService = {
            getImage: vi.fn(),
        };

        const mockOptimizeService = {
            getOptimizedImage: vi.fn(),
        };

        const app: TestingModule = await Test.createTestingModule({
            controllers: [OptimizeController],
            providers: [
                {
                    provide: OptimizeService,
                    useValue: mockOptimizeService,
                },
                {
                    provide: AllowService,
                    useValue: mockAllowService,
                },
                {
                    provide: ImgLoaderService,
                    useValue: mockImgLoaderService,
                },
            ],
        }).compile();

        optimizeController = app.get<OptimizeController>(OptimizeController);
    });

    describe("getPreview - negative scenarios for query parameters", () => {
        let mockResponse: Partial<Response>;

        beforeEach(() => {
            mockResponse = {
                setHeader: vi.fn().mockReturnThis(),
                status: vi.fn().mockReturnThis(),
                send: vi.fn(),
            };
        });

        it("should throw BadRequestException if src parameter is missing", async () => {
            await expect(
                optimizeController.getPreview(
                    "",
                    "1920",
                    "jpeg",
                    "80",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException("Parameter 'src' is required."),
            );
        });

        it("should throw BadRequestException if size parameter is missing", async () => {
            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "",
                    "jpeg",
                    "80",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException("Parameter 'size' is required."),
            );
        });

        it("should throw BadRequestException if size is zero", async () => {
            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "0",
                    "jpeg",
                    "80",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException(
                    "Parameter 'size' should be a positive integer.",
                ),
            );
        });

        it("should throw BadRequestException if size is negative", async () => {
            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "-100",
                    "jpeg",
                    "80",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException(
                    "Parameter 'size' should be a positive integer.",
                ),
            );
        });

        it("should throw BadRequestException if format parameter is missing", async () => {
            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "1920",
                    "",
                    "80",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException("Parameter 'format' is required."),
            );
        });

        it("should throw BadRequestException if format is not supported", async () => {
            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "1920",
                    "gif",
                    "80",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException("Parameter 'format' is not supported."),
            );
        });

        it("should throw BadRequestException if quality is not a number", async () => {
            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "1920",
                    "jpeg",
                    "abc",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException("Parameter 'quality' is not a number."),
            );
        });

        it("should throw BadRequestException if quality is less than 1", async () => {
            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "1920",
                    "jpeg",
                    "0",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException(
                    "Parameter 'quality' must be in range 1-100.",
                ),
            );
        });

        it("should throw BadRequestException if quality is greater than 100", async () => {
            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "1920",
                    "jpeg",
                    "101",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException(
                    "Parameter 'quality' must be in range 1-100.",
                ),
            );
        });

        it("should throw BadRequestException if src is not allowed", async () => {
            mockAllowService.isAllowedSources.mockReturnValue(false);

            await expect(
                optimizeController.getPreview(
                    "https://malicious.com/image.jpg",
                    "1920",
                    "jpeg",
                    "80",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException(
                    "Parameter 'src' has an not allowed value.",
                ),
            );
        });

        it("should throw BadRequestException if size is not allowed", async () => {
            mockAllowService.isAllowedSources.mockReturnValue(true);
            mockAllowService.isAllowedSizes.mockReturnValue(false);

            await expect(
                optimizeController.getPreview(
                    "https://example.com/image.jpg",
                    "5000",
                    "jpeg",
                    "80",
                    mockResponse as Response,
                ),
            ).rejects.toThrow(
                new BadRequestException(
                    "Parameter 'size' has an not allowed value.",
                ),
            );
        });
    });
});

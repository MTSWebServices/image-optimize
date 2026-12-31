import { Transform, type TransformFnParams } from "class-transformer";
import {
    IsDefined,
    IsIn,
    IsInt,
    IsOptional,
    IsUrl,
    Max,
    Min,
} from "class-validator";
import { Formats } from "../enums/formats.js";

function decimalInteger({ value }: TransformFnParams): number {
    return typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : NaN;
}

export class OptimizeQueryDto {
    @IsDefined({ message: "Parameter 'src' is required." })
    @IsUrl(
        {
            protocols: ["http", "https"],
            require_protocol: true,
            require_tld: false,
            validate_length: false,
        },
        { message: "Parameter 'src' must be an HTTP(S) URL." },
    )
    src: string;

    @Transform(decimalInteger)
    @IsDefined({ message: "Parameter 'size' is required." })
    @Max(Number.MAX_SAFE_INTEGER)
    @Min(1, { message: "Parameter 'size' should be a positive integer." })
    @IsInt({ message: "Parameter 'size' should be a positive integer." })
    size: number;

    @IsDefined({ message: "Parameter 'format' is required." })
    @IsIn([...Object.values(Formats), "auto"], {
        message: "Parameter 'format' is not supported.",
    })
    format: Formats | "auto";

    @IsOptional()
    @Transform(decimalInteger)
    @Min(1, { message: "Parameter 'quality' must be in range 1-100." })
    @Max(100, { message: "Parameter 'quality' must be in range 1-100." })
    @IsInt({ message: "Parameter 'quality' must be an integer." })
    quality?: number;
}

import { Transform, Type } from 'class-transformer';

import {
    ArrayMaxSize,
    ArrayUnique,
    IsArray,
    IsBoolean,
    IsDateString,
    IsInt,
    IsNotEmpty,
    IsNumber,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';


const trimValue = ({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;

    const trimmed = value.trim();

    return trimmed === '' ? undefined : trimmed;
};


const parseNumber = ({ value }: { value: unknown }) => {
    if (value === '' || value === undefined) return undefined;

    return Number(value);
};


const parseBoolean = ({ value }: { value: unknown }) => {
    if (value === true || value === false) return value;

    if (value === 'true') return true;
    if (value === 'false') return false;

    return value;
};

const parseGenres = ({ value }: { value: unknown }) => {

    if (typeof value !== 'string') {
        return value;
    }

    try {
        const parsed = JSON.parse(value);

        return parsed;
    } catch {
        return value.split(',').map((genre) => genre.trim());
    }
};

export class CreateMovieDto {

    @Transform(trimValue)
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    title: string;


    @Transform(parseNumber)
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(600)
    durationMin: number;


    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(255)
    originalTitle?: string;


    @IsOptional()
    @Transform(trimValue)
    @IsString()
    overview?: string;


    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(500)
    tagline?: string;


    @IsOptional()
    @Transform(trimValue)
    @IsDateString()
    releaseDate?: string;


    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(10)
    originalLanguage?: string;


    @IsOptional()
    @Transform(parseGenres)
    @IsArray()
    @ArrayUnique()
    @ArrayMaxSize(20)
    @IsString({ each: true })
    genres?: string[];


    @IsOptional()
    @Transform(trimValue)
    @IsString()
    trailerUrl?: string;


    @IsOptional()
    @Transform(parseNumber)
    @IsNumber({ maxDecimalPlaces: 1 })
    @Min(0)
    @Max(10)
    voteAverage?: number;


    @IsOptional()
    @Transform(parseNumber)
    @IsInt()
    @Min(0)
    voteCount?: number;


    @IsOptional()
    @Transform(parseBoolean)
    @IsBoolean()
    adult?: boolean;


    @IsOptional()
    @Transform(trimValue)
    @IsString()
    @MaxLength(20)
    certification?: string;


    @IsOptional()
    @Transform(parseNumber)
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(9999.99)
    scheduleWeight?: number;

}
import { BadRequestException } from "@nestjs/common";
import { UploadedMovieImage } from "../types/movie-image.types";

const MAX_POSTER_SIZE = 1024 * 1024 * 5;// 5 MB
const MAX_BACKDROP_SIZE = 1024 * 1024 * 8; // 8MB

function detectImageMimeType(buffer: Buffer): string | null {

    //JPEG
    if (
        buffer.length >= 3 &&
        buffer[0] === 0xFF &&
        buffer[1] === 0xD8 &&
        buffer[2] === 0xFF
    ) {
        return 'image/jpeg';
    }

    // PNG
    const pngSignature = Buffer.from([
        0x89, 0x50, 0x4e, 0x47,
        0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    if (
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(pngSignature)
    ) {
        return 'image/png';
    }

    // WEBP
    if (
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
        return 'image/webp';
    }

    return null;
}

export function validateMovieImage(file: Express.Multer.File | undefined, imageType: 'poster' | 'backdrop'): UploadedMovieImage | undefined {
    if (!file) {
        return undefined;
    }

    const maxSize =
        imageType === 'poster'
            ? MAX_POSTER_SIZE
            : MAX_BACKDROP_SIZE;

    if (file.size > maxSize) {
        throw new BadRequestException(`${imageType} exceeds the maximum allowed size`)
    }

    if (!file.buffer || file.buffer.length === 0) {
        throw new BadRequestException(`${imageType} is empty`);
    }

    const detectedMimeType = detectImageMimeType(file.buffer);

    if (!detectedMimeType) {
        throw new BadRequestException(
            `Invalid ${imageType} image format`,
        );
    }

    if (file.mimetype !== detectedMimeType) {
        throw new BadRequestException(
            `${imageType} MIME type does not match its actual file format`,
        );
    }

    return {
        buffer: file.buffer,
        mimeType: detectedMimeType,
    };

}
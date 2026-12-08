import type {} from 'multer';

export type MovieImageType = 'poster' | 'backdrop';

export interface UploadedMovieImage {
    buffer: Buffer;
    mimeType: string;
}

export interface MovieImageFiles {
    poster?: Express.Multer.File[];
    backdrop?: Express.Multer.File[];
}

export interface MovieImageRecord {
    image: Buffer;
    mimeType: string;
}

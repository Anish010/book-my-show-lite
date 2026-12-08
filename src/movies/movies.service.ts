import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { MoviesRepository } from './movies.repository';

import { CreateMovieDto } from './dto/create-movie.dto';
import { UpdateMovieDto } from './dto/update-movie.dto';

import { Movie } from './types/movie.types';

import {
    MovieImageRecord,
    MovieImageType,
    UploadedMovieImage,
    MovieImageFiles,
} from './types/movie-image.types';
import { validateMovieImage } from './utils/image-validation.util';


@Injectable()
export class MoviesService {

    constructor(
        private readonly moviesRepository: MoviesRepository,
    ) {}


    private validateId(id: string): void {

        if (!/^[1-9]\d*$/.test(id)) {
            throw new BadRequestException('Invalid movie ID');
        }
    }


    private validatePagination(
        limit: number,
        offset: number,
    ): void {

        if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            !Number.isInteger(offset) ||
            offset < 0
        ) {
            throw new BadRequestException(
                'Limit must be between 1 and 100, and offset must be non-negative',
            );
        }
    }


    private validateUpdate(dto: UpdateMovieDto): void {

        if (Object.keys(dto).length === 0) {
            throw new BadRequestException(
                'At least one movie field must be provided',
            );
        }

        const requiredFields = [
            'title',
            'durationMin',
            'genres',
            'voteCount',
            'adult',
            'scheduleWeight',
        ];

        for (const field of requiredFields) {

            if (
                Object.prototype.hasOwnProperty.call(dto, field) &&
                (dto as Record<string, unknown>)[field] === null
            ) {
                throw new BadRequestException(
                    `${field} cannot be null`,
                );
            }
        }
    }


    // Create movie
    async createMovie(
        dto: CreateMovieDto,
        createdBy: string,
        files?: MovieImageFiles,
    ): Promise<Movie> {

        const poster = validateMovieImage(
            files?.poster?.[0],
            'poster',
        );

        const backdrop = validateMovieImage(
            files?.backdrop?.[0],
            'backdrop',
        );

        return this.moviesRepository.create(
            dto,
            createdBy,
            poster,
            backdrop,
        );
    }


    // Admin: list all movies
    async getAllMovies(
        limit = 20,
        offset = 0,
    ): Promise<Movie[]> {

        this.validatePagination(limit, offset);

        return this.moviesRepository.findAll(limit, offset);
    }


    // Public: list active movies
    async getActiveMovies(
        limit = 20,
        offset = 0,
    ): Promise<Movie[]> {

        this.validatePagination(limit, offset);

        return this.moviesRepository.findAllActive(limit, offset);
    }


    // Admin: movie details
    async getMovieById(id: string): Promise<Movie> {

        this.validateId(id);

        const movie = await this.moviesRepository.findById(id);

        if (!movie) {
            throw new NotFoundException('Movie not found');
        }

        return movie;
    }


    // Public: active movie details
    async getActiveMovieById(id: string): Promise<Movie> {

        this.validateId(id);

        const movie = await this.moviesRepository.findActiveById(id);

        if (!movie) {
            throw new NotFoundException('Movie not found');
        }

        return movie;
    }


    // Update movie information
    async updateMovie(
        id: string,
        dto: UpdateMovieDto,
    ): Promise<Movie> {

        this.validateId(id);
        this.validateUpdate(dto);

        const movie = await this.moviesRepository.update(id, dto);

        if (!movie) {
            throw new NotFoundException('Movie not found');
        }

        return movie;
    }


    // Replace movie images
    async updateMovieImages(
        id: string,
        files: MovieImageFiles,
    ): Promise<Movie> {

        this.validateId(id);

        const poster = validateMovieImage(
            files.poster?.[0],
            'poster',
        );

        const backdrop = validateMovieImage(
            files.backdrop?.[0],
            'backdrop',
        );

        if (!poster && !backdrop) {
            throw new BadRequestException(
                'Upload at least one image',
            );
        }

        const movie = await this.moviesRepository.updateImages(
            id,
            poster,
            backdrop,
        );

        if (!movie) {
            throw new NotFoundException('Movie not found');
        }

        return movie;
    }


    // Activate/deactivate
    async updateMovieStatus(
        id: string,
        isActive: boolean,
    ): Promise<Movie> {

        this.validateId(id);

        const movie = await this.moviesRepository.updateStatus(
            id,
            isActive,
        );

        if (!movie) {
            throw new NotFoundException('Movie not found');
        }

        return movie;
    }


    // Enable/disable scheduling
    async updateMovieScheduling(
        id: string,
        isSchedulable: boolean,
    ): Promise<Movie> {

        this.validateId(id);

        const movie = await this.moviesRepository.updateScheduling(
            id,
            isSchedulable,
        );

        if (!movie) {
            throw new NotFoundException('Movie not found');
        }

        return movie;
    }


    // Retrieve poster/backdrop
    async getMovieImage(
        id: string,
        type: MovieImageType,
    ): Promise<MovieImageRecord> {

        this.validateId(id);

        const image = await this.moviesRepository.findImage(id, type);

        if (!image) {
            throw new NotFoundException(
                `${type} image not found`,
            );
        }

        return image;
    }

}
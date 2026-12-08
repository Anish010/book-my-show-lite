import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { CreateMovieDto } from "./dto/create-movie.dto";
import { MovieImageRecord, MovieImageType, UploadedMovieImage } from "./types/movie-image.types";
import { Movie } from "./types/movie.types";
import { UpdateMovieDto } from "./dto/update-movie.dto";

const MOVIE_COLUMNS = `
    id::text AS id,

    title,
    duration_min AS "durationMin",

    original_title AS "originalTitle",
    overview,
    tagline,

    release_date::text AS "releaseDate",
    original_language AS "originalLanguage",

    genres,

    CASE
        WHEN poster_image IS NOT NULL
        THEN '/movies/' || id::text || '/poster'
        ELSE NULL
    END AS "post erImageUrl",

    CASE
        WHEN backdrop_image IS NOT NULL
        THEN '/movies/' || id::text || '/backdrop'
        ELSE NULL
    END AS "backdropImageUrl",

    (poster_image IS NOT NULL) AS "hasPosterImage",
    (backdrop_image IS NOT NULL) AS "hasBackdropImage",

    trailer_url AS "trailerUrl",

    vote_average::double precision AS "voteAverage",
    vote_count AS "voteCount",

    adult,
    certification,

    is_active AS "isActive",
    is_schedulable AS "isSchedulable",

    schedule_weight::double precision AS "scheduleWeight",

    created_at AS "createdAt",
    updated_at AS "updatedAt"
`;

@Injectable()
export class MoviesRepository {

    constructor(private readonly databaseService: DatabaseService) { }



    //Create movie with optional images
    async create(dto: CreateMovieDto,
        createdBy: string,
        poster?: UploadedMovieImage,
        backdrop?: UploadedMovieImage
    ): Promise<Movie> {
        const result = await this.databaseService.query<Movie>(
            `INSERT INTO MOVIES (
                title,
                duration_min,
                original_title,
                overview,
                tagline,
                release_date,
                original_language,
                genres,
                poster_image,
                poster_mime_type,
                backdrop_image,
                backdrop_mime_type,
                trailer_url,
                vote_average,
                vote_count,
                adult,
                certification,
                schedule_weight,
                created_by
            )
                VALUES (
                $1, $2, $3, $4, $5, $6, $7,
                $8::jsonb,
                $9, $10, $11, $12,
                $13, $14, $15, $16, $17, $18, $19
            )

            RETURNING ${MOVIE_COLUMNS}
            `,
            [dto.title,
            dto.durationMin,
            dto.originalTitle ?? null,
            dto.overview ?? null,
            dto.tagline ?? null,
            dto.releaseDate ?? null,
            dto.originalLanguage ?? null,
            JSON.stringify(dto.genres ?? []),

            poster?.buffer ?? null,
            poster?.mimeType ?? null,

            backdrop?.buffer ?? null,
            backdrop?.mimeType ?? null,

            dto.trailerUrl ?? null,
            dto.voteAverage ?? null,
            dto.voteCount ?? 0,
            dto.adult ?? false,
            dto.certification ?? null,
            dto.scheduleWeight ?? 1.0,
                createdBy,
            ],
        );

        return result.rows[0];
    }

    //Admin: list all movies
    async findAll(
        limit: number,
        offset: number,
    ): Promise<Movie[]> {
        const result = await this.databaseService.query<Movie>(
            `
                SELECT ${MOVIE_COLUMNS}
                FROM movies
                ORDER BY created_at DESC, id DESC
                LIMIT $1 OFFSET $2
            `,
            [limit, offset],
        );

        return result.rows;
    }

    //Public : list active movies

    async findAllActive(limit: number, offset: number): Promise<Movie[]> {
        const result = await this.databaseService.query<Movie>(
            `
            SELECT ${MOVIE_COLUMNS}
            FROM movies
            WHERE is_active = TRUE
            ORDER BY release_date DESC NULLS LAST, id DESC
            LIMIT $1 OFFSET $2
            `,
            [limit, offset]
        );

        return result.rows;
    }


    // Find a movie by ID (admin)
    async findById(id: string): Promise<Movie | null> {

        const result = await this.databaseService.query<Movie>(
            `
            SELECT ${MOVIE_COLUMNS}
            FROM movies
            WHERE id = $1
            LIMIT 1
            `,
            [id],
        );

        return result.rows[0] ?? null;
    }

    // Find a specific active movie (public)
    async findActiveById(id: string): Promise<Movie | null> {

        const result = await this.databaseService.query<Movie>(
            `
            SELECT ${MOVIE_COLUMNS}
            FROM movies
            WHERE id = $1
              AND is_active = TRUE
            LIMIT 1
            `,
            [id],
        );

        return result.rows[0] ?? null;
    }

    // Update movie metadata
    async update(
        id: string,
        dto: UpdateMovieDto,
    ): Promise<Movie | null> {

        const columnMap: Record<string, string> = {

            title: 'title',
            durationMin: 'duration_min',

            originalTitle: 'original_title',
            overview: 'overview',
            tagline: 'tagline',

            releaseDate: 'release_date',
            originalLanguage: 'original_language',

            genres: 'genres',

            trailerUrl: 'trailer_url',

            voteAverage: 'vote_average',
            voteCount: 'vote_count',

            adult: 'adult',
            certification: 'certification',

            scheduleWeight: 'schedule_weight',

        };

        const entries = Object.entries(columnMap)
            .filter(([key]) => Object.prototype.hasOwnProperty.call(dto, key) && (dto as Record<string, unknown>)[key] !== undefined);

        if (entries.length === 0) {
            return null;
        }

        const values: unknown[] = [id];

        const assignments = entries.map(([key, column]) => {
            const value = (dto as Record<string, unknown>)[key];

            values.push(
                key === 'genres'
                    ? JSON.stringify(value) : value,
            );

            const index = values.length;

            return key === 'genres'
                ? `${column} = $${index}::jsonb`
                : `${column} = $${index}`;


        });
        assignments.push('updated_at = NOW()');

        const result = await this.databaseService.query<Movie>(
            `
            UPDATE movies
            SET ${assignments.join(', ')}
            WHERE id = $1
            RETURNING ${MOVIE_COLUMNS}
            `,
            values,
        );

        return result.rows[0] ?? null;
    }

    // Replace uploaded images
    async updateImages(
        id: string,
        poster?: UploadedMovieImage,
        backdrop?: UploadedMovieImage,
    ): Promise<Movie | null> {

        const values: unknown[] = [id];
        const assignments: string[] = [];

        if (poster) {

            values.push(poster.buffer);
            assignments.push(
                `poster_image = $${values.length}`,
            );

            values.push(poster.mimeType);
            assignments.push(
                `poster_mime_type = $${values.length}`,
            );
        }

        if (backdrop) {

            values.push(backdrop.buffer);
            assignments.push(
                `backdrop_image = $${values.length}`,
            );

            values.push(backdrop.mimeType);
            assignments.push(
                `backdrop_mime_type = $${values.length}`,
            );
        }

        if (assignments.length === 0) {
            return null;
        }

        assignments.push('updated_at = NOW()');

        const result = await this.databaseService.query<Movie>(
            `
            UPDATE movies
            SET ${assignments.join(', ')}
            WHERE id = $1
            RETURNING ${MOVIE_COLUMNS}
            `,
            values,
        );

        return result.rows[0] ?? null;
    }

    // Activate/deactivate movie
    async updateStatus(
        id: string,
        isActive: boolean,
    ): Promise<Movie | null> {

        const result = await this.databaseService.query<Movie>(
            `
            UPDATE movies
            SET
                is_active = $2,
                updated_at = NOW()
            WHERE id = $1
            RETURNING ${MOVIE_COLUMNS}
            `,
            [id, isActive],
        );

        return result.rows[0] ?? null;
    }

    // Enable/disable scheduling
    async updateScheduling(
        id: string,
        isSchedulable: boolean,
    ): Promise<Movie | null> {

        const result = await this.databaseService.query<Movie>(
            `
            UPDATE movies
            SET
                is_schedulable = $2,
                updated_at = NOW()
            WHERE id = $1
            RETURNING ${MOVIE_COLUMNS}
            `,
            [id, isSchedulable],
        );

        return result.rows[0] ?? null;
    }

    // Retrieve binary image for public active movie
    async findImage(
        id: string,
        type: MovieImageType,
    ): Promise<MovieImageRecord | null> {

        const query = type === 'poster'
            ? `
                SELECT
                    poster_image AS image,
                    poster_mime_type AS "mimeType"
                FROM movies
                WHERE id = $1
                  AND is_active = TRUE
                  AND poster_image IS NOT NULL
            `
            : `
                SELECT
                    backdrop_image AS image,
                    backdrop_mime_type AS "mimeType"
                FROM movies
                WHERE id = $1
                  AND is_active = TRUE
                  AND backdrop_image IS NOT NULL
            `;

        const result = await this.databaseService.query<MovieImageRecord>(
            query,
            [id],
        );

        return result.rows[0] ?? null;
    }

}

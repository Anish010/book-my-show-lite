import {
    Controller,
    DefaultValuePipe,
    Get,
    Param,
    ParseIntPipe,
    Query,
    Res,
} from '@nestjs/common';

import {
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';

import type { Response } from 'express';

import { MoviesService } from './movies.service';


@ApiTags('Movies')
@Controller('movies')
export class MoviesController {

    constructor(
        private readonly moviesService: MoviesService,
    ) {}


    @Get()
    @ApiOperation({
        summary: 'Get active movies',
    })
    getMovies(
        @Query('limit', new DefaultValuePipe(20), ParseIntPipe)
        limit: number,

        @Query('offset', new DefaultValuePipe(0), ParseIntPipe)
        offset: number,
    ) {

        return this.moviesService.getActiveMovies(limit, offset);
    }


    @Get(':id/poster')
    @ApiOperation({
        summary: 'Retrieve movie poster',
    })
    async getPoster(
        @Param('id') id: string,
        @Res({ passthrough: true }) response: Response,
    ): Promise<Buffer> {

        const result = await this.moviesService.getMovieImage(
            id,
            'poster',
        );

        response.set({
            'Content-Type': result.mimeType,
            'Content-Length': result.image.length,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
        });

        return result.image;
    }


    @Get(':id/backdrop')
    @ApiOperation({
        summary: 'Retrieve movie backdrop',
    })
    async getBackdrop(
        @Param('id') id: string,
        @Res({ passthrough: true }) response: Response,
    ): Promise<Buffer> {

        const result = await this.moviesService.getMovieImage(
            id,
            'backdrop',
        );

        response.set({
            'Content-Type': result.mimeType,
            'Content-Length': result.image.length,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
        });

        return result.image;
    }


    @Get(':id')
    @ApiOperation({
        summary: 'Get active movie details',
    })
    getMovie(
        @Param('id') id: string,
    ) {

        return this.moviesService.getActiveMovieById(id);
    }

}
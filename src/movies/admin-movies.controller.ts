import {
    Body,
    Controller,
    DefaultValuePipe,
    Get,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
    UploadedFiles,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';

import {
    ApiBearerAuth,
    ApiBody,
    ApiConsumes,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';

import {
    FileFieldsInterceptor,
} from '@nestjs/platform-express';

import { memoryStorage } from 'multer';

import { MoviesService } from './movies.service';

import { CreateMovieDto } from './dto/create-movie.dto';
import { UpdateMovieDto } from './dto/update-movie.dto';
import { UpdateMovieStatusDto } from './dto/update-movie-status.dto';
import { UpdateMovieSchedulingDto } from './dto/update-movie-scheduling.dto';

import type { MovieImageFiles } from './types/movie-image.types';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

import { UserRole } from '../users/types/user-role.enum';

import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/role.decorator';
import type { AuthenticatedUser } from '../users/types/user.types';


@ApiTags('Admin Movies')
@ApiBearerAuth('access-token')

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)

@Controller('admin/movies')
export class AdminMoviesController {

    constructor(
        private readonly moviesService: MoviesService,
    ) {}


    @Post()
    @ApiOperation({
        summary: 'Create a movie with optional poster and backdrop',
    })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            required: ['title', 'durationMin'],
            properties: {
                title: { type: 'string' },
                durationMin: { type: 'number' },
                originalTitle: { type: 'string' },
                overview: { type: 'string' },
                tagline: { type: 'string' },
                releaseDate: { type: 'string', format: 'date' },
                originalLanguage: { type: 'string' },
                genres: {
                    type: 'string',
                    example: '["Action","Drama"]',
                },
                trailerUrl: { type: 'string' },
                voteAverage: { type: 'number' },
                voteCount: { type: 'integer' },
                adult: { type: 'boolean' },
                certification: { type: 'string' },
                scheduleWeight: { type: 'number' },
                poster: { type: 'string', format: 'binary' },
                backdrop: { type: 'string', format: 'binary' },
            },
        },
    })
    @UseInterceptors(
        FileFieldsInterceptor(
            [
                { name: 'poster', maxCount: 1 },
                { name: 'backdrop', maxCount: 1 },
            ],
            {
                storage: memoryStorage(),
                limits: {
                    files: 2,
                    fileSize: 8 * 1024 * 1024,
                },
            },
        ),
    )
    createMovie(
        @Body() dto: CreateMovieDto,
        @UploadedFiles() files: MovieImageFiles,
        @CurrentUser() user: AuthenticatedUser,
    ) {

        return this.moviesService.createMovie(
            dto,
            user.id,
            files,
        );
    }


    @Get()
    @ApiOperation({
        summary: 'Get all movies including inactive movies',
    })
    getAllMovies(
        @Query('limit', new DefaultValuePipe(20), ParseIntPipe)
        limit: number,

        @Query('offset', new DefaultValuePipe(0), ParseIntPipe)
        offset: number,
    ) {

        return this.moviesService.getAllMovies(limit, offset);
    }


    @Get(':id')
    @ApiOperation({
        summary: 'Get movie details for admin',
    })
    getMovie(
        @Param('id') id: string,
    ) {

        return this.moviesService.getMovieById(id);
    }


    @Patch(':id')
    @ApiOperation({
        summary: 'Update movie information',
    })
    updateMovie(
        @Param('id') id: string,
        @Body() dto: UpdateMovieDto,
    ) {

        return this.moviesService.updateMovie(id, dto);
    }


    @Patch(':id/images')
    @ApiOperation({
        summary: 'Replace poster or backdrop',
    })
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(
        FileFieldsInterceptor(
            [
                { name: 'poster', maxCount: 1 },
                { name: 'backdrop', maxCount: 1 },
            ],
            {
                storage: memoryStorage(),
                limits: {
                    files: 2,
                    fileSize: 8 * 1024 * 1024,
                },
            },
        ),
    )
    updateImages(
        @Param('id') id: string,
        @UploadedFiles() files: MovieImageFiles,
    ) {

        return this.moviesService.updateMovieImages(id, files);
    }


    @Patch(':id/status')
    @ApiOperation({
        summary: 'Activate or deactivate movie',
    })
    updateStatus(
        @Param('id') id: string,
        @Body() dto: UpdateMovieStatusDto,
    ) {

        return this.moviesService.updateMovieStatus(
            id,
            dto.isActive,
        );
    }


    @Patch(':id/scheduling')
    @ApiOperation({
        summary: 'Enable or disable movie scheduling',
    })
    updateScheduling(
        @Param('id') id: string,
        @Body() dto: UpdateMovieSchedulingDto,
    ) {

        return this.moviesService.updateMovieScheduling(
            id,
            dto.isScheduled,
        );
    }

}
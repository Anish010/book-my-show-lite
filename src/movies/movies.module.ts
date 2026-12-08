import { Module } from '@nestjs/common';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';
import { AuthModule } from '../auth/auth.module';
import { MoviesRepository } from './movies.repository';
import { AdminMoviesController } from './admin-movies.controller';

@Module({

  imports: [
      AuthModule,
  ],

  controllers: [
      MoviesController,
      AdminMoviesController,
  ],

  providers: [
      MoviesService,
      MoviesRepository,
  ],

  exports: [
      MoviesService,
  ],

})
export class MoviesModule {}

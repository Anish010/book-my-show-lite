import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CatalogModule } from './catalog/catalog.module';
import { HoldsModule } from './holds/holds.module';
import { BookingsModule } from './bookings/bookings.module';
import { PaymentsModule } from './payments/payments.module';
import { DatabaseModule } from './database/database.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { MoviesModule } from './movies/movies.module';
import { ScreensModule } from './screens/screens.module';
import { AdminScreensControllerController } from './src/screens/admin-screens.controller.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    CatalogModule, HoldsModule, BookingsModule, PaymentsModule, DatabaseModule, UsersModule, AuthModule, MoviesModule, ScreensModule],
  controllers: [AppController, AdminScreensControllerController],
  providers: [AppService],
})
export class AppModule {}

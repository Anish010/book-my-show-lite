import { Module } from '@nestjs/common';

import { ScreensRepository } from './screens.repository';

import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { ScreensController } from './screens/screens.controller';
import { AdminScreensController } from './admin-screens.controller.controller';
import { ScreensService } from './screens/screens.service';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
  ],
  controllers: [
    ScreensController,
    AdminScreensController,
  ],
  providers: [
    ScreensService,
    ScreensRepository,
  ],
  exports: [
    ScreensService,
  ],
})
export class ScreensModule {}
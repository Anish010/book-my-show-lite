import { Controller, Get, Param } from '@nestjs/common';
import { ScreensService } from './screens.service';

@Controller('screens')
export class ScreensController {
  constructor(
    private readonly screensService: ScreensService,
  ) {}

  @Get()
  getScreens() {
    return this.screensService.getActiveScreens();
  }

  @Get(':id/seats')
  getScreenSeats(@Param('id') id: string) {
    return this.screensService.getActiveScreenSeats(id);
  }

  @Get(':id')
  getScreen(@Param('id') id: string) {
    return this.screensService.getActiveScreen(id);
  }
}
import {
    BadRequestException,
    Injectable,
    NotFoundException,
  } from '@nestjs/common';
import { ScreensRepository } from '../screens.repository';
import { ScreenSeat } from '../types/screen-seat.types';
import { Screen } from '../types/screen.types';
import { UpdateScreenDto } from '../dto/update-screen.dto';
  
  
  @Injectable()
  export class ScreensService {
    constructor(
      private readonly screensRepository: ScreensRepository,
    ) {}
  
    async getActiveScreens(): Promise<Screen[]> {
      return this.screensRepository.findAllActive();
    }
  
    async getAllScreens(): Promise<Screen[]> {
      return this.screensRepository.findAll();
    }
  
    async getActiveScreen(id: string): Promise<Screen> {
      this.validateId(id);
  
      const screen = await this.screensRepository.findById(id, true);
  
      if (!screen) {
        throw new NotFoundException('Active screen not found');
      }
  
      return screen;
    }
  
    async getAdminScreen(id: string): Promise<Screen> {
      this.validateId(id);
  
      const screen = await this.screensRepository.findById(id);
  
      if (!screen) {
        throw new NotFoundException('Screen not found');
      }
  
      return screen;
    }
  
    async getActiveScreenSeats(id: string): Promise<ScreenSeat[]> {
      await this.getActiveScreen(id);
  
      return this.screensRepository.findSeatsByScreenId(id);
    }
  
    async getAdminScreenSeats(id: string): Promise<ScreenSeat[]> {
      await this.getAdminScreen(id);
  
      return this.screensRepository.findSeatsByScreenId(id);
    }
  
    async updateScreen(
      id: string,
      dto: UpdateScreenDto,
    ): Promise<Screen> {
      this.validateId(id);
  
      const existingScreen = await this.getAdminScreen(id);
  
      if (Object.keys(dto).length === 0) {
        throw new BadRequestException(
          'At least one field must be provided',
        );
      }
  
      const firstShowTime =
        dto.firstShowTime ?? existingScreen.firstShowTime;
  
      const lastShowStartTime =
        dto.lastShowStartTime ?? existingScreen.lastShowStartTime;
  
      if (
        this.timeToSeconds(lastShowStartTime) <=
        this.timeToSeconds(firstShowTime)
      ) {
        throw new BadRequestException(
          'Last show start time must be later than first show time',
        );
      }
  
      const updatedScreen = await this.screensRepository.update(id, dto);
  
      if (!updatedScreen) {
        throw new NotFoundException('Screen not found');
      }
  
      return updatedScreen;
    }
  
    private validateId(id: string): void {
      if (!/^[1-9]\d*$/.test(id)) {
        throw new BadRequestException('Invalid screen ID');
      }
    }
  
    private timeToSeconds(time: string): number {
      const [hours, minutes, seconds = '0'] = time.split(':');
  
      return (
        Number(hours) * 3600 +
        Number(minutes) * 60 +
        Number(seconds)
      );
    }
  }
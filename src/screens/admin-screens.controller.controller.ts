import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    UseGuards,
} from '@nestjs/common';

import { UpdateScreenDto } from './dto/update-screen.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/types/user-role.enum';
import { ScreensService } from './screens/screens.service';
import { Roles } from '../common/decorators/role.decorator';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@ApiTags('Admin Screens')
@ApiBearerAuth('access-token')

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)

@Controller('admin/screens')
export class AdminScreensController {
    constructor(
        private readonly screensService: ScreensService,
    ) { }

    @Get()
    getScreens() {
        console.log('Admin Screens controller reached');
        return this.screensService.getAllScreens();
    }

    // @Get()
    // getScreens() {
    //     return this.screensService.getAllScreens();
    // }

    @Get(':id/seats')
    getScreenSeats(@Param('id') id: string) {
        return this.screensService.getAdminScreenSeats(id);
    }

    @Patch(':id')
    updateScreen(
        @Param('id') id: string,
        @Body() dto: UpdateScreenDto,
    ) {
        return this.screensService.updateScreen(id, dto);
    }
}
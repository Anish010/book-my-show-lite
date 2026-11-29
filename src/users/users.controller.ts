import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from './users.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from './types/user.types';
import { UpdateProfileDto } from './dto/update-profile.dto';

@ApiTags('Users')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
    constructor(private readonly userService: UsersService) { }

    //get logged-in user profile
    @Get('me')
    @ApiOperation({
        summary: 'Get current user profile',
    })
    getProfile(
        @CurrentUser() user: AuthenticatedUser,
    ) {
        return {
            success: true,
            user
        }
    }

    // Update logged-in user profile
    @Patch('me')
    @ApiOperation({
        summary: 'Update current user profile',
    })
    updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
        return this.userService.updateProfile(
            user.id,
            dto
        );
    }
}

import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {

    constructor(private readonly authService: AuthService) { }

    @Post('register')
    @ApiOperation({
        summary: 'Register a new customer',
    })
    @ApiResponse({
        status: 201,
        description: 'Registration successful'
    })
    @ApiResponse({
        status: 409,
        description: 'Email or phone number already registered',
    })
    register(
        @Body() dto: RegisterDto,
    ) {

        return this.authService.register(dto);

    }


    @Post('login')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Login customer and generate JWT',
    })
    @ApiResponse({
        status: 200,
        description: 'Login successful',
    })
    @ApiResponse({
        status: 401,
        description: 'Invalid credentials',
    })
    login(
        @Body() dto: LoginDto,
    ) {

        return this.authService.login(dto);

    }
}

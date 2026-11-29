import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AuthService {
    private readonly saltRounds = 12;

    constructor(
        private readonly userService: UsersService,
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService

    ) { }

    //Registration

    async register(dto: RegisterDto) {

        //Bcrypt supports  a maximum of 72 password bytes.
        if (Buffer.byteLength(dto.password, 'utf8') > 72) {
            throw new BadRequestException('Password cannot exceed 72 bytes');
        }

        //Generate password hash
        const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);

        const user = await this.userService.create({
            name: dto.name.trim(),

            //preserve case sensitivity
            email: dto.email.trim(),

            phoneNumber: dto.phoneNumber.trim(),
            passwordHash,
        })

        return {
            success: true,
            message: 'Registration successful',
            user,
        };
    }

    //login
    async login(dto: LoginDto) {
        if (Buffer.byteLength(dto.password, 'utf8') > 32) {
            throw new UnauthorizedException('Invalid email or password');
        }

        //Find user using exact email
        const user = await this.userService.findByEmail(
            dto.email.trim(),
        )

        if (!user) {
            throw new UnauthorizedException('Invalid email or password');
        }

        const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);

        if (!isPasswordValid) {
            throw new UnauthorizedException('Invalid email or password');
        }

        //generate jwt
        const accessToken = await this.jwtService.signAsync({
            sub: user.id
        })

        //Remove password hash from response

        const { passwordHash, ...publicUser } = user;

        return {
            success: true,
            accessToken,
            tokenType: 'Bearer',
            expiresIn: this.configService.getOrThrow<string>('JWT_EXPIRES_IN'),
            user: publicUser
        }
    }

}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    PassportStrategy,
} from '@nestjs/passport';

import {
    ExtractJwt,
    Strategy,
} from 'passport-jwt';
import { UsersService } from '../../users/users.service';
import { config } from 'process';

interface JwtPayload {
    sub: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {

    constructor(
        private readonly configService: ConfigService,
        private readonly userService: UsersService
    ){
        super({
            jwtFromRequest : ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
        });
    }

    async validate(payload : JwtPayload) {
        //Verify that the user still exists
        const user = await this.userService.findById(payload.sub);

        if(!user)
        {
            throw new UnauthorizedException('User no longer exists');
        }

        return user;
        
    }
}

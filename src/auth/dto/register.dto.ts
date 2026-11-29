import {
    IsEmail,
    IsString,
    IsNotEmpty,
    MinLength,
    MaxLength,
    Matches,
  } from 'class-validator';
  
  import { ApiProperty } from '@nestjs/swagger';
  
  export class RegisterDto {
  
    @ApiProperty({
      example: 'Anish',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;
  
  
    @ApiProperty({
      example: 'anish@example.com',
    })
    @IsEmail()
    @MaxLength(255)
    email: string;
   
  
    @ApiProperty({
      example: '+919876543210',
      description: 'Phone number in international E.164 format',
    })
    @IsString()
    @Matches(/^\+[1-9]\d{7,14}$/, {
      message: 'Phone number must use international E.164 format',
    })
    phoneNumber: string;
  
  
    @ApiProperty({
      example: 'MyPassword123!',
      minLength: 8,
    })
    @IsString()
    @MinLength(8)
    @MaxLength(72)
    password: string;
  
  }
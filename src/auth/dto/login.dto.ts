import {
    IsEmail,
    IsString,
    IsNotEmpty,
    MaxLength,
  } from 'class-validator';
  
  import { ApiProperty } from '@nestjs/swagger';
  
  export class LoginDto {
  
    @ApiProperty({
      example: 'anish@example.com',
    })
    @IsEmail()
    @MaxLength(255)
    email: string;
  
  
    @ApiProperty({
      example: 'MyPassword123!',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(72)
    password: string;
  
  }
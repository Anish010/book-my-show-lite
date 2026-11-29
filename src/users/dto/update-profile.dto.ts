import {
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
    Matches,
  } from 'class-validator';
  
  import { ApiPropertyOptional } from '@nestjs/swagger';
  
  export class UpdateProfileDto {
  
    @ApiPropertyOptional({
      example: 'Anish Kumar',
    })
    @IsOptional()
    @IsString()
    @MinLength(2)
    @MaxLength(100)
    @Matches(/\S/, {
      message: 'Name cannot contain only whitespace',
    })
    name?: string;
  
  
    @ApiPropertyOptional({
      example: '+919876543210',
    })
    @IsOptional()
    @IsString()
    @Matches(/^\+[1-9]\d{7,14}$/)
    phoneNumber?: string;
  
  }
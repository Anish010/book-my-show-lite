import {
    IsBoolean,
    IsNotEmpty,
    IsOptional,
    IsString,
    Matches,
    MaxLength,
    ValidateIf,
  } from 'class-validator';
  
  const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
  
  export class UpdateScreenDto {
    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @IsNotEmpty()
    @MaxLength(50)
    name?: string;
  
    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @Matches(TIME_REGEX, {
      message: 'firstShowTime must be in HH:mm or HH:mm:ss format',
    })
    firstShowTime?: string;
  
    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @Matches(TIME_REGEX, {
      message: 'lastShowStartTime must be in HH:mm or HH:mm:ss format',
    })
    lastShowStartTime?: string;
  
    @ValidateIf((_object, value) => value !== undefined)
    @IsBoolean()
    isActive?: boolean;
  }
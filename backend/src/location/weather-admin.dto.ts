import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { WeatherProviderId } from './location.types';

export class UpdateWeatherConfigurationDto {
  @IsIn(['OPEN_METEO', 'WEATHER_API'])
  activeProvider!: WeatherProviderId;

  @IsBoolean()
  fallbackEnabled!: boolean;

  @IsIn(['OPEN_METEO', 'WEATHER_API'])
  fallbackProvider!: WeatherProviderId;
}

export class WeatherHealthQueryDto {
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng!: number;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;
}

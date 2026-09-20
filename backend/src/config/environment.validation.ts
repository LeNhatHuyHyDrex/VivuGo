import { plainToInstance } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min, validateSync } from 'class-validator';

/**
 * Variables required by the backend foundation. Provider-specific variables are
 * validated when their module is enabled, not silently defaulted here.
 */
class EnvironmentVariables {
  @IsIn(['development', 'test', 'staging', 'production'])
  NODE_ENV!: string;

  @IsInt()
  @Min(1)
  APP_PORT!: number;

  @IsString()
  DATABASE_URL!: string;

  @IsString()
  DIRECT_URL!: string;

  @IsString()
  CORS_ORIGINS!: string;

  @IsOptional()
  @IsString()
  FIREBASE_PROJECT_ID?: string;

  @IsOptional()
  @IsString()
  FIREBASE_PRIVATE_KEY_PATH?: string;

  @IsOptional()
  @IsString()
  WEATHER_API_KEY?: string;

  @IsOptional()
  @IsString()
  WEATHER_API_BASE_URL?: string;

  @IsOptional()
  @IsString()
  PAYOS_CHECKSUM_KEY?: string;

  @IsOptional()
  @IsString()
  PAYMENT_ENVIRONMENT?: string;
}

export function validateEnvironment(config: Record<string, unknown>) {
  const normalized = {
    ...config,
    APP_PORT: Number(config.APP_PORT ?? 0),
  };
  const validated = plainToInstance(EnvironmentVariables, normalized, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, {
    skipMissingProperties: false,
    whitelist: true,
    forbidNonWhitelisted: false,
  });

  if (errors.length > 0) {
    const missing = errors.flatMap((error) => Object.values(error.constraints ?? {})).join('; ');
    throw new Error(`Invalid backend environment: ${missing}`);
  }

  return normalized;
}

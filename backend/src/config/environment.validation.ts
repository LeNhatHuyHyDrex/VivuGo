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
  GOOGLE_PLACES_API_KEY?: string;

  @IsOptional()
  @IsString()
  SERPAPI_API_KEY?: string;

  @IsOptional()
  @IsString()
  SERPAPI_ENGINE?: string;

  @IsOptional()
  @IsString()
  WEATHER_API_KEY?: string;

  @IsOptional()
  @IsString()
  WEATHER_API_BASE_URL?: string;

  @IsOptional()
  @IsString()
  OPEN_METEO_BASE_URL?: string;

  @IsOptional()
  @IsIn(['OPEN_METEO', 'WEATHER_API'])
  WEATHER_PROVIDER?: string;

  @IsOptional()
  @IsIn(['OPEN_METEO', 'WEATHER_API'])
  WEATHER_FALLBACK_PROVIDER?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  WEATHER_FALLBACK_ENABLED?: string;

  /**
   * Map basemap provider. `NONE` (default) means no tile/JS SDK is configured,
   * so clients must surface an explicit "map provider not configured" limitation.
   */
  @IsOptional()
  @IsIn(['NONE', 'GOOGLE_MAPS'])
  MAP_PROVIDER?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  WEATHER_TIMEOUT_MS?: number;

  @IsOptional()
  @IsString()
  PAYOS_CHECKSUM_KEY?: string;

  @IsOptional()
  @IsString()
  PAYMENT_ENVIRONMENT?: string;

  /**
   * Cloudinary signed upload (API_CONTRACT §3A). Optional: when absent the media module reports
   * 503 rather than signing with empty credentials. The secret is server-only and never returned.
   */
  @IsOptional()
  @IsString()
  CLOUDINARY_CLOUD_NAME?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_API_KEY?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_API_SECRET?: string;

  @IsOptional()
  @IsString()
  CLOUDINARY_UPLOAD_PRESET?: string;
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

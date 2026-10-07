import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import {
  Coordinates,
  NormalizedWeather,
  WeatherProviderConfiguration,
  WeatherProviderId,
  WeatherProviderStatus,
} from './location.types';
import { OpenMeteoProvider } from './open-meteo.provider';
import { WeatherProvider, WeatherProviderError } from './weather-provider';
import { WeatherApiClient } from './weatherapi.client';

const SETTING_KEY = 'weather.provider.config';

export type ManagedWeatherResult = NormalizedWeather & {
  providerUsed: WeatherProviderId;
  fallbackUsed: boolean;
};

@Injectable()
export class WeatherProviderManager {
  private readonly logger = new Logger(WeatherProviderManager.name);
  private cachedConfiguration?: WeatherProviderConfiguration;
  private readonly defaults: WeatherProviderConfiguration;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
    private readonly openMeteo: OpenMeteoProvider,
    private readonly weatherApi: WeatherApiClient
  ) {
    const active = this.parseProvider(config.get<string>('WEATHER_PROVIDER')) ?? 'OPEN_METEO';
    const fallback =
      this.parseProvider(config.get<string>('WEATHER_FALLBACK_PROVIDER')) ?? 'WEATHER_API';
    this.defaults = {
      activeProvider: active,
      fallbackEnabled: config.get<string>('WEATHER_FALLBACK_ENABLED') !== 'false',
      fallbackProvider: fallback,
    };
  }

  async getConfiguration(force = false): Promise<WeatherProviderConfiguration> {
    if (!force && this.cachedConfiguration) return this.cachedConfiguration;
    try {
      const setting = await this.prisma.systemSetting.findUnique({ where: { key: SETTING_KEY } });
      this.cachedConfiguration = setting ? this.parseConfiguration(setting.value) : this.defaults;
    } catch {
      this.cachedConfiguration = this.defaults;
    }
    return this.cachedConfiguration;
  }

  async updateConfiguration(
    input: Omit<WeatherProviderConfiguration, 'updatedAt'>,
    updatedBy: string
  ): Promise<WeatherProviderConfiguration> {
    this.assertConfiguration(input);
    const saved = await this.prisma.systemSetting.upsert({
      where: { key: SETTING_KEY },
      create: {
        key: SETTING_KEY,
        value: input as Prisma.InputJsonValue,
        description: 'Active and fallback weather provider selection.',
        updatedBy,
      },
      update: { value: input as Prisma.InputJsonValue, updatedBy },
    });
    this.cachedConfiguration = { ...input, updatedAt: saved.updatedAt.toISOString() };
    return this.cachedConfiguration;
  }

  async getWeather(
    location: Coordinates,
    date: string,
    configuration?: WeatherProviderConfiguration
  ): Promise<ManagedWeatherResult> {
    const selected = configuration ?? (await this.getConfiguration());
    const active = this.provider(selected.activeProvider);
    try {
      return {
        ...(await active.getWeather(location, date)),
        providerUsed: active.id,
        fallbackUsed: false,
      };
    } catch (error) {
      if (!(error instanceof WeatherProviderError)) throw error;
      if (!selected.fallbackEnabled || selected.fallbackProvider === active.id) throw error;
      const fallback = this.provider(selected.fallbackProvider);
      this.logger.warn(`weather provider ${active.id} failed; falling back to ${fallback.id}`);
      return {
        ...(await fallback.getWeather(location, date)),
        providerUsed: fallback.id,
        fallbackUsed: true,
      };
    }
  }

  async statuses(location: Coordinates, date: string): Promise<WeatherProviderStatus[]> {
    return Promise.all([
      this.openMeteo.healthCheck(location, date),
      this.weatherApi.healthCheck(location, date),
    ]);
  }

  testProvider(provider: WeatherProviderId, location: Coordinates, date: string) {
    if (!this.parseProvider(provider)) throw new BadRequestException('Unknown weather provider.');
    return this.provider(provider).healthCheck(location, date);
  }

  cacheKey(configuration: WeatherProviderConfiguration): string {
    return `${configuration.activeProvider}:${configuration.fallbackEnabled}:${configuration.fallbackProvider}`;
  }

  private provider(id: WeatherProviderId): WeatherProvider {
    return id === 'OPEN_METEO' ? this.openMeteo : this.weatherApi;
  }

  private parseConfiguration(value: Prisma.JsonValue): WeatherProviderConfiguration {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return this.defaults;
    const record = value as Record<string, unknown>;
    const candidate = {
      activeProvider: this.parseProvider(record.activeProvider) ?? this.defaults.activeProvider,
      fallbackEnabled:
        typeof record.fallbackEnabled === 'boolean'
          ? record.fallbackEnabled
          : this.defaults.fallbackEnabled,
      fallbackProvider:
        this.parseProvider(record.fallbackProvider) ?? this.defaults.fallbackProvider,
    };
    try {
      this.assertConfiguration(candidate);
      return candidate;
    } catch {
      return this.defaults;
    }
  }

  private parseProvider(value: unknown): WeatherProviderId | undefined {
    return value === 'OPEN_METEO' || value === 'WEATHER_API' ? value : undefined;
  }

  private assertConfiguration(value: Omit<WeatherProviderConfiguration, 'updatedAt'>): void {
    if (!this.parseProvider(value.activeProvider) || !this.parseProvider(value.fallbackProvider)) {
      throw new BadRequestException('Unknown weather provider.');
    }
    if (value.fallbackEnabled && value.activeProvider === value.fallbackProvider) {
      throw new BadRequestException('Fallback provider must differ from the active provider.');
    }
  }
}

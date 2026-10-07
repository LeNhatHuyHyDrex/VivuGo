import { WeatherApiClient, normalizeWeatherApiCondition } from './weatherapi.client';

describe('WeatherApiClient', () => {
  afterEach(() => jest.restoreAllMocks());

  it('normalizes WeatherAPI condition codes', () => {
    expect(normalizeWeatherApiCondition(1000)).toBe('clear');
    expect(normalizeWeatherApiCondition(1189)).toBe('rain');
    expect(normalizeWeatherApiCondition(1276)).toBe('thunderstorm');
  });

  it('maps responses without returning the API key', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        location: { tz_id: 'Asia/Ho_Chi_Minh' },
        current: {
          temp_c: 29,
          feelslike_c: 33,
          humidity: 78,
          precip_mm: 0,
          wind_kph: 10,
          wind_degree: 120,
          condition: { text: 'Có mây', code: 1003 },
        },
        forecast: {
          forecastday: [
            {
              date: '2026-09-20',
              day: {
                mintemp_c: 25,
                maxtemp_c: 31,
                totalprecip_mm: 1,
                daily_chance_of_rain: 30,
                condition: { code: 1003 },
              },
              astro: { sunrise: '05:35 AM', sunset: '05:45 PM' },
            },
          ],
        },
      }),
    } as Response);
    const provider = new WeatherApiClient({
      get: jest.fn((key: string) => (key === 'WEATHER_API_KEY' ? 'private-value' : undefined)),
    } as never);
    const result = await provider.getWeather({ lat: 16.0544, lng: 108.2022 }, '2026-09-20');

    expect(result).toMatchObject({
      condition: 'partly_cloudy',
      temperatureC: 29,
      precipitationProbability: 30,
    });
    expect(JSON.stringify(result)).not.toContain('private-value');
  });

  it('reports missing credentials without making a request', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const provider = new WeatherApiClient({ get: jest.fn() } as never);
    await expect(provider.getWeather({ lat: 16, lng: 108 }, '2026-09-20')).rejects.toThrow(
      'not configured'
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

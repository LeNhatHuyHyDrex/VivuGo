import { OpenMeteoProvider, normalizeOpenMeteoCode } from './open-meteo.provider';

describe('OpenMeteoProvider', () => {
  afterEach(() => jest.restoreAllMocks());

  it('normalizes WMO conditions', () => {
    expect(normalizeOpenMeteoCode(0)).toBe('clear');
    expect(normalizeOpenMeteoCode(63)).toBe('rain');
    expect(normalizeOpenMeteoCode(95)).toBe('thunderstorm');
  });

  it('maps provider data to the VivuGo weather model', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        timezone: 'Asia/Ho_Chi_Minh',
        current: {
          temperature_2m: 30,
          apparent_temperature: 34,
          relative_humidity_2m: 70,
          precipitation: 0.2,
          weather_code: 2,
          wind_speed_10m: 12,
          wind_direction_10m: 90,
        },
        daily: {
          time: ['2026-09-20'],
          weather_code: [2],
          temperature_2m_max: [32],
          temperature_2m_min: [25],
          precipitation_probability_max: [40],
          sunrise: ['2026-09-20T05:35'],
          sunset: ['2026-09-20T17:45'],
        },
      }),
    } as Response);
    const provider = new OpenMeteoProvider({ get: jest.fn() } as never);
    const result = await provider.getWeather({ lat: 16.0544, lng: 108.2022 }, '2026-09-20');

    expect(result).toMatchObject({
      condition: 'partly_cloudy',
      temperatureC: 30,
      minTemperatureC: 25,
      maxTemperatureC: 32,
      precipitationProbability: 40,
    });
    expect(String((global.fetch as jest.Mock).mock.calls[0][0])).not.toContain('key=');
  });

  it('reports timeout/provider failures without leaking request data', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('network'));
    const provider = new OpenMeteoProvider({ get: jest.fn() } as never);
    await expect(
      provider.getWeather({ lat: 16.0544, lng: 108.2022 }, '2026-09-20')
    ).rejects.toThrow('Open-Meteo is unavailable');
  });
});

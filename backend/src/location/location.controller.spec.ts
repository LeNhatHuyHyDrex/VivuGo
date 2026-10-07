import { BadRequestException } from '@nestjs/common';
import { LocationController } from './location.controller';
import { LocationService } from './location.service';
import { WeatherService } from './weather.service';

describe('LocationController', () => {
  const markers = jest.fn();
  const weather = jest.fn();
  const controller = new LocationController(
    { markers } as unknown as LocationService,
    { weather } as unknown as WeatherService
  );

  beforeEach(() => jest.clearAllMocks());

  it('parses bbox, type, bookable and limit into the service query', async () => {
    markers.mockResolvedValue({ data: [] });
    await controller.markers(
      '16.05',
      '108.2',
      undefined,
      '16.0',
      '108.1',
      '16.2',
      '108.4',
      'PLACE',
      'true',
      '20'
    );
    expect(markers).toHaveBeenCalledWith({
      center: { lat: 16.05, lng: 108.2 },
      radiusKm: undefined,
      bbox: { minLat: 16.0, minLng: 108.1, maxLat: 16.2, maxLng: 108.4 },
      type: 'PLACE',
      bookableOnly: true,
      limit: 20,
    });
  });

  it('defaults to the Đà Nẵng discovery centre', async () => {
    markers.mockResolvedValue({ data: [] });
    await controller.markers();
    expect(markers).toHaveBeenCalledWith(
      expect.objectContaining({ center: { lat: 16.0544, lng: 108.2022 } })
    );
  });

  it('rejects a non-numeric radius', () => {
    expect(() => controller.markers('16', '108', 'abc')).toThrow(BadRequestException);
  });

  it('rejects non-numeric coordinates before calling the service', () => {
    expect(() => controller.markers('abc', '108')).toThrow(BadRequestException);
    expect(() => controller.markers('16', 'abc')).toThrow(BadRequestException);
    expect(markers).not.toHaveBeenCalled();
  });

  it('rejects non-numeric bounding-box coordinates', () => {
    expect(() => controller.markers('16', '108', undefined, 'abc', '108', '17', '109')).toThrow(
      BadRequestException
    );
  });
});

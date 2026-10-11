import { BadRequestException } from '@nestjs/common';
import { TripService } from './trip.service';

/** Persistence contract of the trip editor: what the user saw is what is stored and returned. */
describe('TripService — snapshot persistence and input hygiene', () => {
  const createMock = jest.fn();
  const prisma = {
    trip: { create: createMock },
    place: { findMany: jest.fn().mockResolvedValue([]) },
    restaurant: { findMany: jest.fn().mockResolvedValue([]) },
    accommodation: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const service = new TripService(prisma as never);

  const baseItem = {
    id: 'a',
    kind: 'PLACE' as const,
    title: 'Bán đảo Sơn Trà',
    date: '2026-12-01',
    source: 'AI_GENERATED' as const,
  };

  beforeEach(() => {
    createMock.mockReset();
    createMock.mockImplementation(({ data }) =>
      Promise.resolve({
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
        sourceTrip: null,
        days: [],
      }),
    );
  });

  it('stores image, coordinates, times, unit price and lodging stay data on the item', async () => {
    await service.create({
      ownerId: 'user-1',
      title: 'Đà Nẵng',
      destination: 'Đà Nẵng',
      travelers: 2,
      budgetMinor: 5_000_000,
      items: [
        {
          ...baseItem,
          startTime: '10:30',
          endTime: '12:15',
          durationMinutes: 105,
          estimatedCostMinor: 200_000,
          unitCostMinor: 100_000,
          quantity: 2,
          costSource: 'VND_CATALOG',
          latitude: 16.1,
          longitude: 108.27,
          imageUrl: 'https://example.com/a.jpg',
          address: 'Sơn Trà',
        },
        {
          ...baseItem,
          id: 'stay',
          kind: 'ACCOMMODATION',
          title: 'Khách sạn',
          estimatedCostMinor: 3_000_000,
          lodging: {
            nights: 2,
            rooms: 1,
            checkInDate: '2026-12-01',
            checkOutDate: '2026-12-03',
            pricePerNightMinor: 1_500_000,
          },
        },
      ],
    });

    const data = createMock.mock.calls[0][0].data;
    expect(data.travelers).toBe(2);
    expect(data.budgetMinor).toBe(5_000_000n);
    expect(data.startDate).toEqual(new Date('2026-12-01T00:00:00.000Z'));
    const rows = data.days.create.flatMap((day: any) => day.items.create);
    // The stay sorts first, then the sights follow the clock.
    expect(rows[0].kind).toBe('ACCOMMODATION');
    expect(rows[0].snapshot.lodging.nights).toBe(2);
    expect(rows[0].estimatedCostMinor).toBe(3_000_000n);
    const place = rows.find((row: any) => row.kind === 'PLACE');
    expect(place.endTime).toBe('12:15');
    expect(place.durationMinutes).toBe(105);
    expect(place.snapshot).toMatchObject({
      imageUrl: 'https://example.com/a.jpg',
      lat: 16.1,
      lng: 108.27,
      unitCostMinor: 100_000,
      quantity: 2,
      costSource: 'VND_CATALOG',
    });
  });

  it('never persists Null Island coordinates or non-http image urls', async () => {
    await service.create({
      ownerId: 'user-1',
      title: 'x',
      destination: 'y',
      items: [{ ...baseItem, latitude: 0, longitude: 0, imageUrl: 'javascript:alert(1)' }],
    });
    const row = createMock.mock.calls[0][0].data.days.create[0].items.create[0];
    expect(row.snapshot).toBe(require('@prisma/client').Prisma.JsonNull);
  });

  it('keeps empty planned days so every day tab survives a save', async () => {
    await service.create({
      ownerId: 'user-1',
      title: 'x',
      destination: 'y',
      days: [{ date: '2026-12-01', title: 'Ngày biển' }, { date: '2026-12-02' }],
      items: [{ ...baseItem }],
    });
    const days = createMock.mock.calls[0][0].data.days.create;
    expect(days).toHaveLength(2);
    expect(days[0].title).toBe('Ngày biển');
    expect(days[1].items.create).toHaveLength(0);
  });

  it('rejects a malformed item with 400 instead of failing inside Prisma', async () => {
    await expect(
      service.create({ ownerId: 'user-1', title: 'x', destination: 'y', items: [{ ...baseItem, date: 'tomorrow' }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({ ownerId: 'user-1', title: 'x', destination: 'y', items: [{ ...baseItem, title: '  ' }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createMock).not.toHaveBeenCalled();
  });
});

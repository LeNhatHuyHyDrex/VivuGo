import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { FirebaseService } from '../auth/firebase.service';
import { DatabaseModule } from '../database/database.module';
import { PrismaService } from '../database/prisma.service';
import { TripGroupService } from './trip-group.service';
import { TripModule } from './trip.module';
import { TripService } from './trip.service';

describe('trip module wiring', () => {
  it('injects PrismaService so trip grouping is persisted, not silently in-memory', async () => {
    const tripGroup = { findMany: jest.fn().mockResolvedValue([]) };
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule, DatabaseModule, TripModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ tripGroup })
      .overrideProvider(FirebaseService)
      .useValue({ verifyToken: jest.fn() })
      .compile();

    expect(moduleRef.get(TripService)).toBeInstanceOf(TripService);

    const groups = moduleRef.get(TripGroupService);
    await expect(groups.listGroups()).resolves.toEqual([]);
    expect(tripGroup.findMany).toHaveBeenCalled();

    await moduleRef.close();
  });
});

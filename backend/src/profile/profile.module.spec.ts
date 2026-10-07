import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { FirebaseService } from '../auth/firebase.service';
import { PrismaService } from '../database/prisma.service';
import { ProfileModule } from './profile.module';
import { ProfileService } from './profile.service';

describe('profile module wiring', () => {
  it('resolves ProfileService with the global PrismaService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule, ProfileModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(FirebaseService)
      .useValue({ verifyToken: jest.fn() })
      .compile();

    expect(moduleRef.get(ProfileService)).toBeInstanceOf(ProfileService);
    await moduleRef.close();
  });
});

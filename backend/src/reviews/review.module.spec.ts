import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { FirebaseService } from '../auth/firebase.service';
import { PrismaService } from '../database/prisma.service';
import { ReviewModule } from './review.module';
import { ReviewService } from './review.service';

describe('review module wiring', () => {
  it('resolves ReviewService with the global PrismaService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule, ReviewModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(FirebaseService)
      .useValue({ verifyToken: jest.fn() })
      .compile();

    expect(moduleRef.get(ReviewService)).toBeInstanceOf(ReviewService);
    await moduleRef.close();
  });
});

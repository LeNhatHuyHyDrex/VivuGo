import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { FirebaseService } from '../auth/firebase.service';
import { PrismaService } from '../database/prisma.service';
import { NotificationModule } from './notification.module';
import { NotificationService } from './notification.service';

describe('notification module wiring', () => {
  it('resolves NotificationService with the global PrismaService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule, NotificationModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(FirebaseService)
      .useValue({ verifyToken: jest.fn() })
      .compile();

    expect(moduleRef.get(NotificationService)).toBeInstanceOf(NotificationService);
    await moduleRef.close();
  });
});

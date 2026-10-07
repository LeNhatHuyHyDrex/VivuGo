import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { FirebaseService } from '../auth/firebase.service';
import { PrismaService } from '../database/prisma.service';
import { AdminBookingController } from './admin-booking.controller';
import { AdminClaimController } from './admin-claim.controller';
import { AdminOverviewController } from './admin-overview.controller';
import { AdminPaymentController } from './admin-payment.controller';
import { AdminReviewController } from './admin-review.controller';
import { AdminModule } from './admin.module';
import { AdminService } from './admin.service';

describe('admin module wiring', () => {
  it('resolves the admin service and every admin controller with the global PrismaService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
        AdminModule,
      ],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(FirebaseService)
      .useValue({ verifyToken: jest.fn() })
      .compile();

    expect(moduleRef.get(AdminService)).toBeInstanceOf(AdminService);
    expect(moduleRef.get(AdminOverviewController)).toBeInstanceOf(AdminOverviewController);
    expect(moduleRef.get(AdminClaimController)).toBeInstanceOf(AdminClaimController);
    expect(moduleRef.get(AdminBookingController)).toBeInstanceOf(AdminBookingController);
    expect(moduleRef.get(AdminPaymentController)).toBeInstanceOf(AdminPaymentController);
    expect(moduleRef.get(AdminReviewController)).toBeInstanceOf(AdminReviewController);
    await moduleRef.close();
  });
});

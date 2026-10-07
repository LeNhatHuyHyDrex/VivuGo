import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { FirebaseService } from '../auth/firebase.service';
import { BookingModule } from './booking.module';
import { BookingService } from './booking.service';
import { PaymentModule } from '../payments/payment.module';
import { PaymentService } from '../payments/payment.service';
import { PrismaService } from '../database/prisma.service';

describe('booking/payment module wiring', () => {
  it('resolves BookingService and PaymentService with the global PrismaService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule, BookingModule, PaymentModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(FirebaseService)
      .useValue({ verifyToken: jest.fn() })
      .compile();

    expect(moduleRef.get(BookingService)).toBeInstanceOf(BookingService);
    expect(moduleRef.get(PaymentService)).toBeInstanceOf(PaymentService);
    await moduleRef.close();
  });
});

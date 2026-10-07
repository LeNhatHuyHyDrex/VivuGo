import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { FirebaseService } from '../auth/firebase.service';
import { DatabaseModule } from '../database/database.module';
import { PrismaService } from '../database/prisma.service';
import { MediaModule } from './media.module';
import { MediaService } from './media.service';

describe('media module wiring', () => {
  it('resolves MediaService with a global ConfigService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
        DatabaseModule,
        MediaModule,
      ],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(FirebaseService)
      .useValue({ verifyToken: jest.fn() })
      .compile();

    expect(moduleRef.get(MediaService)).toBeInstanceOf(MediaService);
    await moduleRef.close();
  });
});

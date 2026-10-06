import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { FirebaseService } from './firebase.service';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { RolesGuard } from './roles.guard';
import { OptionalAuthGuard } from './firebase-auth.guard';

@Global()
@Module({
  controllers: [AuthController],
  providers: [
    FirebaseService,
    AuthService,
    {
      provide: APP_GUARD,
      useClass: OptionalAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
  exports: [FirebaseService, AuthService],
})
export class AuthModule {}

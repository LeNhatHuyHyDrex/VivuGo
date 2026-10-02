import 'express-serve-static-core';
import { AuthenticatedUser } from '../auth/auth.types';

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
    user?: AuthenticatedUser;
    rawBody?: Buffer;
  }
}

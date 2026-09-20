import { UserRoleEnum, UserStatus } from '@prisma/client';

export interface DecodedFirebaseToken {
  uid: string;
  email?: string;
  phone_number?: string;
  name?: string;
  picture?: string;
}

export interface AuthenticatedUser {
  id: string;
  firebaseUid: string;
  email: string | null;
  displayName: string | null;
  status: UserStatus;
  roles: UserRoleEnum[];
  partnerId: string | null;
}

export const PERMISSIONS_METADATA_KEY = 'requiredPermissions';

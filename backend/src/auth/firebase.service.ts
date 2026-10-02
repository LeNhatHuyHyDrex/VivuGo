import { Injectable, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { DecodedFirebaseToken } from './auth.types';

/**
 * Firebase Admin SDK service.
 *
 * Uses firebase-admin v13+ modular API:
 *   - `initializeApp` / `cert` / `getApps` from the top-level namespace
 *   - `getAuth` from 'firebase-admin/auth'
 *
 * Gracefully skips initialization when env vars are absent (test/CI).
 */
@Injectable()
export class FirebaseService implements OnModuleInit {
  private initialized = false;

  onModuleInit() {
    this.initializeApp();
  }

  private initializeApp() {
    if (this.initialized) return;

    const projectId = process.env.FIREBASE_PROJECT_ID;
    const keyPath = process.env.FIREBASE_PRIVATE_KEY_PATH ?? process.env.GOOGLE_APPLICATION_CREDENTIALS;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;

    if (!projectId || (!keyPath && !privateKey)) {
      // In test/CI environments, skip initialization.
      // The guard will reject requests without valid tokens anyway.
      return;
    }

    try {
      // Dynamic imports to avoid top-level TS issues with CJS/ESM interop
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const admin = require('firebase-admin');
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { getAuth } = require('firebase-admin/auth');

      const serviceAccount = keyPath
        ? JSON.parse(fs.readFileSync(path.resolve(process.cwd(), keyPath), 'utf-8'))
        : { project_id: projectId, client_email: process.env.FIREBASE_CLIENT_EMAIL, private_key: privateKey?.replace(/\\\\n/g, '\\n') };
      if (!serviceAccount.client_email || !serviceAccount.private_key) return;

      if (admin.getApps().length === 0) {
        admin.initializeApp({
          credential: admin.cert(serviceAccount),
          projectId,
        });
      }
      this.initialized = true;
    } catch {
      // Initialization failure is non-fatal at bootstrap.
      // verifyToken will return null when not initialized.
    }
  }

  async verifyToken(idToken: string): Promise<DecodedFirebaseToken | null> {
    if (!this.initialized) return null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { getAuth } = require('firebase-admin/auth');
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const admin = require('firebase-admin');

      const app = admin.getApps()[0];
      if (!app) return null;

      const decoded = await getAuth(app).verifyIdToken(idToken);
      return {
        uid: decoded.uid,
        email: decoded.email,
        phone_number: decoded.phoneNumber,
        name: decoded.name,
        picture: decoded.picture,
      };
    } catch {
      return null;
    }
  }

  isInitialized(): boolean {
    return this.initialized;
  }
}

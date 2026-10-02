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
  private initializationStatus: 'not_configured' | 'credential_file_missing' | 'initialized' | 'initialization_failed' = 'not_configured';

  onModuleInit() {
    this.initializeApp();
  }

  private initializeApp() {
    if (this.initialized) return;

    const projectId = process.env.FIREBASE_PROJECT_ID;
    const keyPath = process.env.FIREBASE_PRIVATE_KEY_PATH;

    if (!projectId || !keyPath) {
      // In test/CI environments, skip initialization.
      // The guard will reject requests without valid tokens anyway.
      return;
    }

    const candidates = [path.resolve(process.cwd(), keyPath), path.resolve(__dirname, '../../', keyPath), path.resolve(__dirname, '../../../', keyPath)];
    const resolvedPath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!resolvedPath) {
      this.initializationStatus = 'credential_file_missing';
      return;
    }

    try {
      // Dynamic imports to avoid top-level TS issues with CJS/ESM interop
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const admin = require('firebase-admin');
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { getAuth } = require('firebase-admin/auth');

      const raw = fs.readFileSync(resolvedPath, 'utf-8');
      const serviceAccount = JSON.parse(raw);

      if (admin.getApps().length === 0) {
        admin.initializeApp({
          credential: admin.cert(serviceAccount),
          projectId,
        });
      }
      this.initialized = true;
      this.initializationStatus = 'initialized';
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

  status() {
    return { initialized: this.initialized, state: this.initializationStatus, projectConfigured: Boolean(process.env.FIREBASE_PROJECT_ID), credentialPathConfigured: Boolean(process.env.FIREBASE_PRIVATE_KEY_PATH) };
  }
}

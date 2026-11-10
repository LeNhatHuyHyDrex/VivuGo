import { Injectable, Logger } from '@nestjs/common';

export interface PushMessage {
  title: string;
  body?: string;
  /** App route opened when the notification is tapped, e.g. `/bookings/<id>`. */
  deepLink?: string;
  data?: Record<string, string>;
}

/** FCM error codes meaning the device token is dead and must stop being used. */
const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

/**
 * Thin wrapper over firebase-admin messaging. The admin app is initialised by `FirebaseService`;
 * when it is not configured (CI, missing key) sending is a quiet no-op so business flows never fail.
 */
@Injectable()
export class FcmPushSender {
  private readonly logger = new Logger(FcmPushSender.name);

  /** Returns the tokens FCM reported as permanently invalid. */
  async send(tokens: string[], message: PushMessage): Promise<string[]> {
    if (tokens.length === 0) return [];
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const admin = require('firebase-admin');
      const app = admin.getApps()[0];
      if (!app) return [];
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { getMessaging } = require('firebase-admin/messaging');
      const response = await getMessaging(app).sendEachForMulticast({
        tokens,
        notification: { title: message.title, ...(message.body ? { body: message.body } : {}) },
        data: { ...(message.data ?? {}), ...(message.deepLink ? { deepLink: message.deepLink } : {}) },
        android: { priority: 'high', notification: { channelId: 'vivugo_default' } },
      });
      const dead: string[] = [];
      response.responses.forEach((result: { success: boolean; error?: { code?: string } }, index: number) => {
        if (!result.success && result.error?.code && DEAD_TOKEN_CODES.has(result.error.code)) dead.push(tokens[index]);
      });
      return dead;
    } catch (error) {
      this.logger.warn(`FCM send failed: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  }
}

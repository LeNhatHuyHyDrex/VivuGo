import { Injectable, LoggerService } from '@nestjs/common';
import { redact } from './redact.util';

@Injectable()
export class RedactingLogger implements LoggerService {
  log(message: unknown, context?: string) {
    console.log(
      JSON.stringify({
        level: 'info',
        context,
        message: redact(message),
        timestamp: new Date().toISOString(),
      })
    );
  }

  error(message: unknown, trace?: string, context?: string) {
    console.error(
      JSON.stringify({
        level: 'error',
        context,
        message: redact(message),
        trace: trace ? '[REDACTED]' : undefined,
        timestamp: new Date().toISOString(),
      })
    );
  }

  warn(message: unknown, context?: string) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        context,
        message: redact(message),
        timestamp: new Date().toISOString(),
      })
    );
  }

  debug(message: unknown, context?: string) {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(
        JSON.stringify({
          level: 'debug',
          context,
          message: redact(message),
          timestamp: new Date().toISOString(),
        })
      );
    }
  }

  verbose(message: unknown, context?: string) {
    this.debug(message, context);
  }
}
